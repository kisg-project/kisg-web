import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  env: {} as Record<string, string | undefined>,
  due: true as boolean,
  claimError: null as { message: string } | null,
  applyError: null as { message: string } | null,
};
const rpcCalls: [string, Record<string, unknown> | undefined][] = [];
const rpc = vi.fn((name: string, args?: Record<string, unknown>) => {
  rpcCalls.push([name, args]);
  if (name === "meta_spend_claim") {
    return Promise.resolve({ data: state.claimError ? null : state.due, error: state.claimError });
  }
  if (name === "meta_spend_apply") {
    const rows = (args?.p_rows ?? []) as unknown[];
    return Promise.resolve({
      data: state.applyError ? null : rows.length,
      error: state.applyError,
    });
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
            META_GRAPH_URL: "https://graph.uji",
            META_GRAPH_VERSION: "v26.0",
          }) as Record<string, string>
        )[key] ?? state.env[key],
    },
  ),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ rpc }) }));

const { metaSpendEnabled, spendMonths, syncMetaSpend } = await import("./spend");

const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();
const NOW = new Date("2026-12-16T03:00:00Z");

function insightsPage(next?: string) {
  return {
    data: [
      {
        campaign_id: "960000000000001",
        campaign_name: "Kampanye A",
        spend: "1500000.40",
        impressions: "120000",
        clicks: "3400",
        actions: [
          { action_type: "link_click", value: "3400" },
          { action_type: "lead", value: "25" },
        ],
      },
      { campaign_id: "960000000000002" },
    ],
    ...(next ? { paging: { next } } : {}),
  };
}

beforeEach(() => {
  state.env = { META_AD_ACCOUNT_ID: "900000000000001", META_ACCESS_TOKEN: "token-capi" };
  state.due = true;
  state.claimError = null;
  state.applyError = null;
  rpcCalls.length = 0;
  rpc.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url) =>
    Promise.resolve(
      Response.json(url.pathname.endsWith("/insights") ? insightsPage() : { currency: "IDR" }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

describe("spendMonths", () => {
  it("mengambil bulan berjalan sampai hari ini dan bulan lalu penuh, termasuk pergantian tahun", () => {
    expect(spendMonths(NOW)).toEqual([
      { month: "2026-12-01", since: "2026-12-01", until: "2026-12-16" },
      { month: "2026-11-01", since: "2026-11-01", until: "2026-11-30" },
    ]);
    expect(spendMonths(new Date("2027-01-01T01:00:00Z"))).toEqual([
      { month: "2027-01-01", since: "2027-01-01", until: "2027-01-01" },
      { month: "2026-12-01", since: "2026-12-01", until: "2026-12-31" },
    ]);
  });
});

describe("syncMetaSpend", () => {
  it("aktif dengan akun iklan dan token, token iklan khusus didahulukan", async () => {
    expect(metaSpendEnabled()).toBe(true);
    state.env.META_ADS_ACCESS_TOKEN = "token-iklan";
    await syncMetaSpend(NOW);
    expect(fetchMock.mock.calls[0]?.[1].headers).toEqual({ Authorization: "Bearer token-iklan" });
    state.env.META_AD_ACCOUNT_ID = undefined;
    expect(metaSpendEnabled()).toBe(false);
  });

  it("mengambil biaya per kampanye untuk dua bulan dan menyimpannya", async () => {
    expect(await syncMetaSpend(NOW)).toEqual({ synced: true, campaigns: 4 });
    const urls = fetchMock.mock.calls.map(([url]) => url.toString());
    expect(urls[0]).toBe("https://graph.uji/v26.0/act_900000000000001?fields=currency");
    const insights = new URL(urls[1] ?? "");
    expect(insights.pathname).toBe("/v26.0/act_900000000000001/insights");
    expect(insights.searchParams.get("level")).toBe("campaign");
    expect(insights.searchParams.get("time_range")).toBe(
      JSON.stringify({ since: "2026-12-01", until: "2026-12-16" }),
    );
    const apply = rpcCalls.filter(([name]) => name === "meta_spend_apply");
    expect(apply.map(([, args]) => args?.p_month)).toEqual(["2026-12-01", "2026-11-01"]);
    expect(apply[0]?.[1]?.p_rows).toEqual([
      {
        campaign_id: "960000000000001",
        campaign_name: "Kampanye A",
        spend: "1500000.40",
        impressions: "120000",
        clicks: "3400",
        leads: "25",
      },
      {
        campaign_id: "960000000000002",
        campaign_name: "",
        spend: "0",
        impressions: "0",
        clicks: "0",
        leads: "0",
      },
    ]);
  });

  it("mengikuti halaman berikutnya hanya di host Graph", async () => {
    let page = 0;
    fetchMock.mockImplementation((url) => {
      if (!url.pathname.endsWith("/insights"))
        return Promise.resolve(Response.json({ currency: "IDR" }));
      page++;
      if (page === 1) {
        return Promise.resolve(
          Response.json(
            insightsPage("https://graph.uji/v26.0/act_900000000000001/insights?after=x"),
          ),
        );
      }
      return Promise.resolve(Response.json(insightsPage("https://jahat.contoh/insights")));
    });
    expect(await syncMetaSpend(NOW)).toEqual({ synced: true, campaigns: 6 });
  });

  it("tidak berjalan kalau belum waktunya dan mematikan penanda tanpa konfigurasi", async () => {
    state.due = false;
    expect(await syncMetaSpend(NOW)).toEqual({ synced: false, campaigns: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    state.env.META_AD_ACCOUNT_ID = undefined;
    expect(await syncMetaSpend(NOW)).toEqual({ synced: false, campaigns: 0 });
    expect(rpcCalls.at(-1)?.[0]).toBe("meta_spend_disable");
    state.env.META_AD_ACCOUNT_ID = "900000000000001";
    state.claimError = { message: "timeout" };
    await expect(syncMetaSpend(NOW)).rejects.toThrow("Sinkron biaya iklan gagal dimulai: timeout");
  });

  it("menolak akun selain rupiah dan mencatat alasannya", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ currency: "USD" })));
    await expect(syncMetaSpend(NOW)).rejects.toThrow("Mata uang akun iklan USD");
    expect(rpcCalls.at(-1)).toEqual([
      "meta_spend_failed",
      { p_error: "Mata uang akun iklan USD, biaya hanya dicatat dalam rupiah." },
    ]);
  });

  it("data yang tidak dikenali dan gagal simpan dicatat sebagai kegagalan", async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(
        Response.json(url.pathname.endsWith("/insights") ? { data: "rusak" } : { currency: "IDR" }),
      ),
    );
    await expect(syncMetaSpend(NOW)).rejects.toThrow("Data biaya iklan dari Meta tidak dikenali.");
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({})));
    await expect(syncMetaSpend(NOW)).rejects.toThrow("Akun iklan Meta tidak dikenali.");
    fetchMock.mockImplementation((url) =>
      Promise.resolve(
        Response.json(url.pathname.endsWith("/insights") ? insightsPage() : { currency: "IDR" }),
      ),
    );
    state.applyError = { message: "putus" };
    await expect(syncMetaSpend(NOW)).rejects.toThrow("Biaya iklan gagal disimpan: putus");
    expect(rpcCalls.at(-1)?.[0]).toBe("meta_spend_failed");
  });
});
