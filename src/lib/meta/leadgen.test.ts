import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  env: {} as Record<string, string | undefined>,
  events: [] as Record<string, unknown>[],
  claimError: null as { message: string } | null,
  receiveError: null as { message: string } | null,
  ingest: [{ lead_id: "lead-1", is_new: true, already: false }] as unknown[] | null,
  ingestError: null as { message: string } | null,
  formName: null as string | null,
};
const rpcCalls: [string, Record<string, unknown>][] = [];
const inserts: Record<string, unknown>[] = [];
const rpc = vi.fn((name: string, args: Record<string, unknown>) => {
  rpcCalls.push([name, args]);
  if (name === "meta_leadgen_receive") {
    return Promise.resolve({ data: state.receiveError ? null : 2, error: state.receiveError });
  }
  if (name === "meta_leadgen_claim") {
    return Promise.resolve({
      data: state.claimError ? null : state.events,
      error: state.claimError,
    });
  }
  if (name === "ingest_meta_lead") {
    return Promise.resolve({ data: state.ingest, error: state.ingestError });
  }
  return Promise.resolve({ data: null, error: null });
});

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
  env: new Proxy(
    {},
    {
      get: (_target, key: string) =>
        (
          ({
            NEXT_PUBLIC_SITE_URL: "https://kisgroup.co.id",
            META_GRAPH_URL: "https://graph.uji/",
            META_GRAPH_VERSION: "v26.0",
          }) as Record<string, string>
        )[key] ?? state.env[key],
    },
  ),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc,
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: state.formName ? { name: state.formName } : null }),
        }),
      }),
      insert: (row: Record<string, unknown>) => {
        inserts.push({ table, ...row });
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

const { metaLeadAdsEnabled, processMetaLeads, receiveMetaLeads } = await import("./leadgen");

const graphLead = {
  id: "910000000000001",
  created_time: "2026-12-16T03:00:00+0000",
  form_id: "920000000000001",
  ad_id: "940000000000001",
  adset_id: "950000000000001",
  campaign_id: "960000000000001",
  platform: "ig",
  is_organic: false,
  field_data: [
    { name: "full_name", values: ["Budi"] },
    { name: "phone_number", values: ["081299001234"] },
    { name: "kapan_beli", values: ["Segera"] },
  ],
};

const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  state.env = {
    META_APP_SECRET: "rahasia-aplikasi-uji",
    META_WEBHOOK_VERIFY_TOKEN: "token-verifikasi-uji",
    META_PAGE_ACCESS_TOKEN: "token-halaman",
  };
  state.events = [{ id: "evt-1", leadgen_id: "910000000000001", form_id: null, ad_id: null }];
  state.claimError = null;
  state.receiveError = null;
  state.ingest = [{ lead_id: "lead-1", is_new: true, already: false }];
  state.ingestError = null;
  state.formName = null;
  rpcCalls.length = 0;
  inserts.length = 0;
  rpc.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url) =>
    Promise.resolve(
      Response.json(
        url.pathname.endsWith("920000000000001") ? { name: "Form Green Village" } : graphLead,
      ),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

describe("metaLeadAdsEnabled dan receiveMetaLeads", () => {
  it("aktif hanya kalau rahasia aplikasi, token verifikasi, dan token halaman ada", () => {
    expect(metaLeadAdsEnabled()).toBe(true);
    state.env.META_PAGE_ACCESS_TOKEN = undefined;
    expect(metaLeadAdsEnabled()).toBe(false);
  });

  it("menyimpan lead dari webhook dan melempar kalau gagal", async () => {
    expect(await receiveMetaLeads([])).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
    expect(await receiveMetaLeads([{ leadgen_id: "1" }])).toBe(2);
    state.receiveError = { message: "putus" };
    await expect(receiveMetaLeads([{ leadgen_id: "1" }])).rejects.toThrow(
      "Lead iklan gagal disimpan: putus",
    );
  });
});

describe("processMetaLeads", () => {
  it("mengambil lead dari Graph, memasukkan ke CRM, mencatat sumber iklan, dan memberi tahu", async () => {
    const onNewLead = vi.fn(() => Promise.resolve());
    expect(await processMetaLeads(onNewLead)).toEqual({ created: 1, failed: 0 });
    expect(rpcCalls[0]).toEqual([
      "meta_leadgen_claim",
      { p_limit: 20, p_worker_url: "https://kisgroup.co.id/api/cron/meta-outbox" },
    ]);
    const [leadUrl, leadInit] = fetchMock.mock.calls[0] ?? [];
    expect(leadUrl?.toString()).toBe(
      "https://graph.uji/v26.0/910000000000001?fields=created_time%2Cfield_data%2Cform_id%2Cad_id%2Cadset_id%2Ccampaign_id%2Cplatform%2Cis_organic",
    );
    expect(leadInit?.headers).toEqual({ Authorization: "Bearer token-halaman" });
    expect(rpcCalls.find(([name]) => name === "ingest_meta_lead")?.[1]).toEqual({
      p_event: "evt-1",
      p_full_name: "Budi",
      p_phone: "+6281299001234",
      p_email: "",
      p_form_id: "920000000000001",
      p_form_name: "Form Green Village",
      p_note: "Kapan beli: Segera",
    });
    expect(inserts).toEqual([
      {
        table: "utm_touchpoints",
        lead_id: "lead-1",
        utm_source: "instagram",
        utm_medium: "lead_ads",
        utm_campaign: "960000000000001",
        utm_content: "940000000000001",
        utm_term: "950000000000001",
        occurred_at: "2026-12-16T03:00:00.000Z",
      },
    ]);
    expect(onNewLead).toHaveBeenCalledWith("lead-1");
  });

  it("memakai nama form yang tersimpan dan tidak memberi tahu ulang lead yang sudah ada", async () => {
    state.formName = "Form tersimpan";
    state.ingest = [{ lead_id: "lead-1", is_new: false, already: false }];
    const onNewLead = vi.fn(() => Promise.resolve());
    await processMetaLeads(onNewLead);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rpcCalls.find(([name]) => name === "ingest_meta_lead")?.[1]).toMatchObject({
      p_form_name: "Form tersimpan",
    });
    expect(onNewLead).not.toHaveBeenCalled();
    state.ingest = [{ lead_id: "lead-1", is_new: false, already: true }];
    expect(await processMetaLeads()).toEqual({ created: 0, failed: 0 });
  });

  it("nomor HP tidak valid gagal permanen tanpa masuk CRM", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({ ...graphLead, field_data: [{ name: "phone_number", values: ["123"] }] }),
      ),
    );
    expect(await processMetaLeads()).toEqual({ created: 0, failed: 1 });
    expect(rpcCalls.at(-1)).toEqual([
      "meta_leadgen_fail",
      { p_event: "evt-1", p_error: "Nomor HP dari Meta tidak valid.", p_permanent: true },
    ]);
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ ...graphLead, field_data: [] })),
    );
    await processMetaLeads();
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({ p_error: "Form iklan tidak berisi nomor HP." });
  });

  it("lead yang tidak ada di Meta gagal permanen, gangguan token dicoba lagi", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { error: { message: "Unsupported get request.", code: 100 } },
          { status: 400 },
        ),
      ),
    );
    await processMetaLeads();
    expect(rpcCalls.at(-1)?.[1]).toEqual({
      p_event: "evt-1",
      p_error: "Unsupported get request.",
      p_permanent: true,
    });
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ error: { code: 190 } }, { status: 401 })),
    );
    await processMetaLeads();
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({
      p_error: "Meta menjawab status 401.",
      p_permanent: false,
    });
    fetchMock.mockImplementation(() => Promise.reject(new Error("ECONNRESET")));
    await processMetaLeads();
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({ p_error: "ECONNRESET", p_permanent: false });
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ field_data: "rusak" })));
    await processMetaLeads();
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({
      p_error: "Isi lead dari Meta tidak dikenali.",
      p_permanent: true,
    });
  });

  it("gagal simpan ke CRM dicoba lagi nanti", async () => {
    state.ingest = null;
    state.ingestError = { message: "deadlock" };
    expect(await processMetaLeads()).toEqual({ created: 0, failed: 1 });
    expect(rpcCalls.at(-1)?.[1]).toMatchObject({
      p_error: "Lead gagal disimpan: deadlock",
      p_permanent: false,
    });
  });

  it("mati tanpa konfigurasi dan melempar kalau antrean tidak terbaca", async () => {
    state.env.META_APP_SECRET = undefined;
    expect(await processMetaLeads()).toEqual({ created: 0, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
    state.env.META_APP_SECRET = "rahasia-aplikasi-uji";
    state.claimError = { message: "timeout" };
    await expect(processMetaLeads()).rejects.toThrow("Antrean lead iklan gagal dibaca: timeout");
  });
});
