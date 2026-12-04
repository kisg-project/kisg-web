import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  GEOCODER_URL: "https://geo.test/reverse",
  GEOCODER_MOCK: undefined as "0" | "1" | undefined,
}));
vi.mock("@/env", () => ({ env }));

const { areaName } = await import("./reverse-geocode");

afterEach(() => {
  env.GEOCODER_MOCK = undefined;
  vi.unstubAllGlobals();
});

describe("areaName", () => {
  it("mode uji tidak memanggil layanan", async () => {
    env.GEOCODER_MOCK = "1";
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    expect(await areaName(-6.2, 106.9)).toBe("Kelurahan Uji, Kecamatan Uji, Kota Uji");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("hanya koordinat yang dikirim, nama daerah disusun dari alamat", async () => {
    const fetcher = vi.fn((url: URL, init: RequestInit) => {
      expect(url.origin + url.pathname).toBe("https://geo.test/reverse");
      expect(url.searchParams.get("lat")).toBe("-6.20000");
      expect(url.searchParams.get("lon")).toBe("106.98765");
      expect(new Headers(init.headers).get("User-Agent")).toMatch(/^KIS-Operasional/);
      return Promise.resolve(
        Response.json({
          address: { village: "Harapan Baru", city_district: "Bekasi Utara", city: "Kota Bekasi" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetcher);
    expect(await areaName(-6.2, 106.987654)).toBe("Harapan Baru, Bekasi Utara, Kota Bekasi");
  });

  it("respons gagal, tanpa alamat, atau jaringan putus menghasilkan null", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("x", { status: 503 })));
    expect(await areaName(0, 0)).toBeNull();
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ error: "Unable to geocode" })));
    expect(await areaName(0, 0)).toBeNull();
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect(await areaName(0, 0)).toBeNull();
  });
});
