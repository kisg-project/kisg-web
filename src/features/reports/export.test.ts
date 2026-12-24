import { describe, expect, it } from "vitest";
import { crmReportExport } from "./export";
import type { SalesReportRow } from "./queries";
import type { CrmReport } from "./schemas";
import { monthsOfStock, salesPace } from "./utils";

const period = { key: "2026-12", from: "2026-12-01", to: "2026-12-31", label: "Desember 2026" };

const report: CrmReport = {
  slaMinutes: 30,
  totals: {
    leads: 40,
    closings: 4,
    revenue: 0,
    spend: 8_000_000,
    generalSpend: 0,
    commission: 2_000_000,
  },
  funnel: [
    { stage: "baru", count: 40 },
    { stage: "sudah_survei", count: 10 },
  ],
  lost: [
    { reason: "harga", count: 3 },
    { reason: "kode-lama", count: 1 },
  ],
  sources: [
    {
      source: "website",
      leads: 30,
      surveyed: 8,
      closings: 3,
      spend: 6_000_000,
      commission: 1_500_000,
    },
    { source: "walk_in", leads: 10, surveyed: 2, closings: 1, spend: 0, commission: 500_000 },
  ],
  response: {
    responded: 36,
    waiting: 2,
    unassigned: 2,
    withinSla: 30,
    medianMinutes: 12.4,
    averageMinutes: null,
  },
  marketing: [
    { userId: "u-1", name: "Rina", leads: 20, responded: 19, medianMinutes: 9.6, closings: 2 },
  ],
  projects: [
    { projectId: "p-1", name: "Sejahtera Green Village", sold: 4, available: 8, averageDays: 21.5 },
  ],
};

const sale: SalesReportRow = {
  dealId: "d-1",
  code: "SPR-001",
  closedAt: "2026-12-10",
  projectName: "Sejahtera Green Village",
  unitCode: "A-1",
  buyerName: "Budi",
  marketingName: null,
  paymentMethod: "kpr",
  status: "booking",
  listPrice: 600_000_000,
  discount: 10_000_000,
  finalPrice: 590_000_000,
  paid: 600_000_000,
};

describe("crmReportExport", () => {
  it("laporan lengkap: tujuh bagian CRM dan penjualan dengan baris total", () => {
    const result = crmReportExport({
      report,
      sales: [sale],
      period,
      projectName: null,
      generatedAt: "2026-12-16T03:00:00Z",
    });
    expect(result.period).toBe("Desember 2026, Semua proyek");
    expect(result.fileName).toBe("laporan crm 2026-12 semua proyek");
    expect(result.sheets.map((sheet) => sheet.name)).toEqual([
      "Ringkasan",
      "Funnel",
      "Sumber",
      "Waktu respons",
      "Marketing",
      "Kecepatan terjual",
      "Alasan batal",
      "Penjualan",
    ]);
    const [summary, funnel, sources, response, marketing, pace, lost, sales] = result.sheets;
    expect(summary?.rows[0]).toEqual([40, 4, 0.1, 12, 8_000_000, 200_000, 2_000_000, 2_500_000]);
    expect(funnel?.rows[1]).toEqual(["Sudah survei", 10, 0.25]);
    expect(sources?.totals).toEqual([
      "Total",
      40,
      10,
      4,
      0.1,
      6_000_000,
      150_000,
      2_000_000,
      2_000_000,
    ]);
    expect(sources?.rows[1]?.[6]).toBeNull();
    expect(response?.columns[1]?.header).toBe("Dalam batas 30 menit");
    expect(response?.rows[0]?.[4]).toBeNull();
    expect(marketing?.rows[0]).toEqual(["Rina", 20, 19, 10, 2, 0.1]);
    const speed = salesPace(4, period.from, period.to);
    expect(pace?.rows[0]).toEqual([
      "Sejahtera Green Village",
      4,
      speed,
      8,
      monthsOfStock(8, speed),
      21.5,
    ]);
    expect(lost?.rows.map((row) => row[0])).toEqual(["Harga tidak cocok", "Lainnya"]);
    expect(sales?.rows[0]?.[12]).toBe(0);
    expect(sales?.totals?.[10]).toBe(590_000_000);
  });

  it("keuangan hanya mendapat penjualan, per proyek", () => {
    const result = crmReportExport({
      report: null,
      sales: [],
      period,
      projectName: "Sejahtera Green Village",
      generatedAt: "2026-12-16T03:00:00Z",
    });
    expect(result.period).toBe("Desember 2026, Sejahtera Green Village");
    expect(result.sheets.map((sheet) => sheet.name)).toEqual(["Penjualan"]);
    expect(result.sheets[0]?.rows).toEqual([]);
  });

  it("kampanye Meta: biaya per lead, konversi, dan total", () => {
    const result = crmReportExport({
      report: null,
      sales: [],
      campaigns: [
        {
          campaignId: "1",
          name: "Kampanye A",
          projectName: "Sejahtera Green Village",
          spend: 1_500_000,
          impressions: 120_000,
          clicks: 3_400,
          metaLeads: 25,
          leads: 20,
          closings: 2,
        },
        {
          campaignId: "2",
          name: "Kampanye B",
          projectName: null,
          spend: 500_000,
          impressions: 10_000,
          clicks: 100,
          metaLeads: 0,
          leads: 0,
          closings: 0,
        },
      ],
      period,
      projectName: null,
      generatedAt: "2026-12-16T03:00:00Z",
    });
    expect(result.sheets.map((sheet) => sheet.name)).toEqual(["Kampanye", "Penjualan"]);
    const [campaigns] = result.sheets;
    expect(campaigns?.rows[0]).toEqual([
      "Kampanye A",
      "Sejahtera Green Village",
      1_500_000,
      120_000,
      3_400,
      25,
      20,
      75_000,
      2,
      0.1,
      750_000,
    ]);
    expect(campaigns?.rows[1]?.[1]).toBe("Belum dihubungkan");
    expect(campaigns?.rows[1]?.[7]).toBeNull();
    expect(campaigns?.totals).toEqual([
      "Total",
      null,
      2_000_000,
      130_000,
      3_500,
      25,
      20,
      100_000,
      2,
      0.1,
      1_000_000,
    ]);
  });
  it("landing page: satu baris per versi, konversi dari pengunjung, dan total", () => {
    const base = {
      landingPageId: "lp-1",
      title: "SGV promo",
      slug: "sgv-promo",
      projectName: "Sejahtera Green Village",
      status: "terbit" as const,
      weight: 50,
      closings: 0,
    };
    const result = crmReportExport({
      report: null,
      sales: [],
      landing: [
        {
          ...base,
          variantId: "a1",
          variantKey: "a",
          isDeleted: false,
          visits: 120,
          visitors: 100,
          leads: 5,
        },
        {
          ...base,
          variantId: "b1",
          variantKey: "b",
          isDeleted: true,
          visits: 90,
          visitors: 80,
          leads: 8,
        },
      ],
      period,
      projectName: null,
      generatedAt: "2026-12-16T03:00:00Z",
    });
    const sheet = result.sheets.find((item) => item.name === "Landing page");
    expect(sheet?.columns.map((column) => column.header)).toEqual([
      "Landing page",
      "Versi",
      "Proyek",
      "Pengunjung",
      "Kunjungan",
      "Lead",
      "Konversi",
      "Closing",
    ]);
    expect(sheet?.rows).toEqual([
      ["SGV promo (/lp/sgv-promo)", "Utama", "Sejahtera Green Village", 100, 120, 5, 0.05, 0],
      [
        "SGV promo (/lp/sgv-promo)",
        "Varian B, dihapus",
        "Sejahtera Green Village",
        80,
        90,
        8,
        0.1,
        0,
      ],
    ]);
    expect(sheet?.totals).toEqual(["Total", null, null, 180, 210, 13, 13 / 180, 0]);
  });
});
