import { describe, expect, it } from "vitest";
import {
  formatDecimal,
  formatMinutes,
  formatPercent,
  groupLandingReport,
  monthLabel,
  monthsOfStock,
  percent,
  periodMonths,
  perItem,
  recentMonths,
  resolvePeriod,
  salesPace,
  spendTitle,
} from "./utils";

const TODAY = "2026-12-06";

describe("resolvePeriod", () => {
  it("bawaan bulan ini sampai hari ini", () => {
    expect(resolvePeriod(undefined, TODAY)).toEqual({
      key: "bulan-ini",
      from: "2026-12-01",
      to: TODAY,
      label: "Desember 2026",
    });
    expect(resolvePeriod("asal", TODAY).key).toBe("bulan-ini");
  });

  it("bulan lalu penuh, termasuk lintas tahun", () => {
    expect(resolvePeriod("bulan-lalu", TODAY)).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(resolvePeriod("bulan-lalu", "2027-01-15")).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      label: "Desember 2026",
    });
  });

  it("rentang beberapa bulan dan tahun berjalan", () => {
    expect(resolvePeriod("3-bulan", TODAY)).toMatchObject({ from: "2026-10-01", to: TODAY });
    expect(resolvePeriod("6-bulan", TODAY)).toMatchObject({ from: "2026-07-01", to: TODAY });
    expect(resolvePeriod("tahun-ini", TODAY)).toMatchObject({
      from: "2026-01-01",
      to: TODAY,
      label: "Tahun 2026",
    });
  });

  it("bulan tertentu, dipotong di hari ini, bulan depan ditolak", () => {
    expect(resolvePeriod("2026-02", TODAY)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolvePeriod("2026-12", TODAY)).toMatchObject({ from: "2026-12-01", to: TODAY });
    expect(resolvePeriod("2027-01", TODAY).key).toBe("bulan-ini");
    expect(resolvePeriod("2026-13", TODAY).key).toBe("bulan-ini");
  });
});

describe("bulan", () => {
  it("label dan daftar bulan terakhir", () => {
    expect(monthLabel("2026-03")).toBe("Maret 2026");
    expect(recentMonths("2026-02-10", 3)).toEqual(["2026-02", "2026-01", "2025-12"]);
  });
});

describe("angka laporan", () => {
  it("persen dan biaya per item aman untuk nol", () => {
    expect(percent(1, 4)).toBe(25);
    expect(percent(1, 0)).toBeNull();
    expect(formatPercent(12.345)).toBe("12,3%");
    expect(formatPercent(null)).toBe("-");
    expect(perItem(2_000_000, 3)).toBe(666_667);
    expect(perItem(2_000_000, 0)).toBeNull();
    expect(perItem(0, 3)).toBeNull();
  });

  it("menit dibaca sebagai menit, jam, atau hari", () => {
    expect(formatMinutes(null)).toBe("-");
    expect(formatMinutes(12.4)).toBe("12 menit");
    expect(formatMinutes(60)).toBe("1 jam");
    expect(formatMinutes(125)).toBe("2 jam 5 menit");
    expect(formatMinutes(2160)).toBe("1,5 hari");
  });

  it("kecepatan terjual per bulan dan sisa stok", () => {
    expect(periodMonths("2026-01-01", "2026-12-31")).toBeCloseTo(12, 0);
    expect(periodMonths("2026-12-06", "2026-12-06")).toBeCloseTo(1 / 30.4375, 5);
    expect(salesPace(6, "2026-07-01", "2026-12-31")).toBeCloseTo(1, 1);
    expect(monthsOfStock(0, 0)).toBe(0);
    expect(monthsOfStock(10, 0)).toBeNull();
    expect(monthsOfStock(10, 2)).toBe(5);
    expect(formatDecimal(2.25)).toBe("2,3");
  });
});

describe("spendTitle", () => {
  it("menyebut sumber, proyek, dan bulan", () => {
    expect(spendTitle({ month: "2026-12", projectName: "Green", source: "meta_lead_ads" })).toBe(
      "Iklan Meta, Green, Desember 2026",
    );
    expect(spendTitle({ month: "2026-11", projectName: null, source: null })).toBe(
      "Umum, semua proyek, November 2026",
    );
  });
});

describe("groupLandingReport", () => {
  const row = (landingPageId: string, variantKey: string, visitors: number, leads: number) => ({
    landingPageId,
    variantKey,
    title: landingPageId === "lp-1" ? "SGV promo" : "SGV KPR",
    slug: landingPageId,
    projectName: "Sejahtera Green Village",
    visits: visitors + 1,
    visitors,
    leads,
    closings: leads > 2 ? 1 : 0,
  });

  it("menjumlahkan varian per landing page dan mengurutkan dari lead terbanyak", () => {
    const groups = groupLandingReport([
      row("lp-1", "a", 100, 2),
      row("lp-1", "b", 80, 4),
      row("lp-2", "a", 300, 3),
    ]);
    expect(groups.map((group) => group.landingPageId)).toEqual(["lp-1", "lp-2"]);
    expect(groups[0]).toMatchObject({ visitors: 180, visits: 182, leads: 6, closings: 1 });
    expect(groups[0]?.variants.map((variant) => variant.variantKey)).toEqual(["a", "b"]);
  });

  it("daftar kosong menghasilkan grup kosong", () => {
    expect(groupLandingReport([])).toEqual([]);
  });
});
