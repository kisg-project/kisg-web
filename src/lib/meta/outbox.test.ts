import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  enabled: true,
  batches: [] as { id: string; payload: unknown }[][],
  sendOk: true,
  upsertError: null as { message: string } | null,
  claimError: null as { message: string } | null,
};
const upserts: { row: Record<string, unknown>; options: unknown }[] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>((name) => {
  if (name === "meta_outbox_claim") {
    if (state.claimError) return Promise.resolve({ data: null, error: state.claimError });
    return Promise.resolve({ data: state.batches.shift() ?? [], error: null });
  }
  return Promise.resolve({ data: null, error: null });
});
const send = vi.fn((events: unknown[]) =>
  Promise.resolve(
    state.sendOk
      ? { ok: true, response: { events_received: events.length } }
      : { ok: false, error: "Token tidak valid.", response: null },
  ),
);
const afterCallbacks: (() => Promise<void>)[] = [];

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: (callback: () => Promise<void>) => {
    afterCallbacks.push(callback);
  },
}));
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://kisgroup.co.id/" } }));
vi.mock("./capi", () => ({
  metaServerEnabled: () => state.enabled,
  sendMetaEvents: send,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc,
    from: () => ({
      upsert: (row: Record<string, unknown>, options: unknown) => {
        upserts.push({ row, options });
        return Promise.resolve({ error: state.upsertError });
      },
    }),
  }),
}));

const { enqueueMetaEvent, flushMetaOutbox, flushMetaOutboxLater } = await import("./outbox");

const rows = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `id-${String(start + index)}`,
    payload: { event_id: `evt-${String(start + index)}` },
  }));

beforeEach(() => {
  state.enabled = true;
  state.batches = [];
  state.sendOk = true;
  state.upsertError = null;
  state.claimError = null;
  upserts.length = 0;
  afterCallbacks.length = 0;
  rpc.mockClear();
  send.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("enqueueMetaEvent", () => {
  it("menyimpan event idempoten berdasarkan event_id", async () => {
    const time = new Date("2026-12-16T03:00:00.000Z");
    expect(
      await enqueueMetaEvent({
        name: "Lead",
        eventId: "evt-1",
        time,
        source: "website",
        leadId: "lead-1",
      }),
    ).toBe(true);
    expect(upserts[0]).toMatchObject({
      row: {
        event_name: "Lead",
        event_id: "evt-1",
        event_time: "2026-12-16T03:00:00.000Z",
        action_source: "website",
        lead_id: "lead-1",
        payload: { event_name: "Lead", event_id: "evt-1" },
      },
      options: { onConflict: "event_id", ignoreDuplicates: true },
    });
  });

  it("tidak mengantre saat integrasi mati dan melempar kesalahan simpan", async () => {
    state.enabled = false;
    const input = { name: "Lead", eventId: "evt-2", time: new Date(), source: "website" as const };
    expect(await enqueueMetaEvent(input)).toBe(false);
    expect(upserts).toEqual([]);
    state.enabled = true;
    state.upsertError = { message: "duplikat" };
    await expect(enqueueMetaEvent(input)).rejects.toThrow("Event Meta gagal diantrekan: duplikat");
  });
});

describe("flushMetaOutbox", () => {
  it("mengirim per batch, mencatat alamat worker, dan menandai hasil", async () => {
    state.batches = [rows(100), rows(3, 100)];
    expect(await flushMetaOutbox()).toEqual({ sent: 103, failed: 0 });
    expect(rpc).toHaveBeenCalledWith("meta_outbox_claim", {
      p_limit: 100,
      p_worker_url: "https://kisgroup.co.id/api/cron/meta-outbox",
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith(
      "meta_outbox_finish",
      expect.objectContaining({ p_ok: true, p_response: { events_received: 3 } }),
    );
  });

  it("batch yang ditolak dijadwalkan ulang dengan alasan", async () => {
    state.batches = [rows(2)];
    state.sendOk = false;
    expect(await flushMetaOutbox()).toEqual({ sent: 0, failed: 2 });
    expect(rpc).toHaveBeenCalledWith("meta_outbox_finish", {
      p_ids: ["id-0", "id-1"],
      p_ok: false,
      p_error: "Token tidak valid.",
      p_response: undefined,
    });
  });

  it("mati tanpa konfigurasi dan melempar kalau antrean tidak terbaca", async () => {
    state.enabled = false;
    expect(await flushMetaOutbox()).toEqual({ sent: 0, failed: 0 });
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["meta_capi_disable"]);
    state.enabled = true;
    state.claimError = { message: "timeout" };
    await expect(flushMetaOutbox()).rejects.toThrow("Antrean Meta gagal dibaca: timeout");
  });

  it("pengiriman setelah respons tidak melempar kesalahan ke pengguna", async () => {
    state.claimError = { message: "timeout" };
    flushMetaOutboxLater();
    expect(afterCallbacks).toHaveLength(1);
    await expect(afterCallbacks[0]?.()).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
    state.enabled = false;
    flushMetaOutboxLater();
    expect(afterCallbacks).toHaveLength(1);
  });
});
