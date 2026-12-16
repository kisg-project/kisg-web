import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env: Record<string, string | undefined> = {};
vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env }));

const { metaServerEnabled, sendMetaEvents } = await import("./capi");

const event = {
  event_name: "Lead",
  event_time: 1,
  event_id: "evt-1",
  action_source: "website" as const,
  user_data: {},
};

beforeEach(() => {
  Object.assign(env, {
    META_DATASET_ID: "1234567890",
    META_ACCESS_TOKEN: "token-uji",
    META_GRAPH_VERSION: "v26.0",
    META_GRAPH_URL: "https://graph.facebook.com/",
    META_TEST_EVENT_CODE: undefined,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendMetaEvents", () => {
  it("mati selama dataset atau token kosong", async () => {
    env.META_ACCESS_TOKEN = undefined;
    expect(metaServerEnabled()).toBe(false);
    expect(await sendMetaEvents([event])).toEqual({
      ok: false,
      error: "Integrasi Meta belum diatur.",
      response: null,
    });
  });

  it("mengirim batch ke dataset dengan token dan kode uji", async () => {
    env.META_TEST_EVENT_CODE = "TEST123";
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ events_received: 1 }), { status: 200 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(metaServerEnabled()).toBe(true);
    expect(await sendMetaEvents([event])).toEqual({ ok: true, response: { events_received: 1 } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v26.0/1234567890/events");
    expect(JSON.parse(init.body as string)).toEqual({
      data: [event],
      access_token: "token-uji",
      test_event_code: "TEST123",
    });
  });

  it("penolakan Meta dan jaringan putus dikembalikan sebagai pesan", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { message: "Invalid parameter" } }), {
            status: 400,
          }),
        ),
      ),
    );
    expect(await sendMetaEvents([event])).toEqual({
      ok: false,
      error: "Invalid parameter",
      response: { error: { message: "Invalid parameter" } },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("bukan json", { status: 502 }))),
    );
    expect(await sendMetaEvents([event])).toMatchObject({
      ok: false,
      error: "Meta menjawab status 502.",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("socket hang up"))),
    );
    expect(await sendMetaEvents([event])).toEqual({
      ok: false,
      error: "socket hang up",
      response: null,
    });
  });
});
