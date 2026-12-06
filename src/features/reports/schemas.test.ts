import { describe, expect, it } from "vitest";
import { crmReportSchema, spendSchema } from "./schemas";

const base = {
  month: "2026-12",
  projectId: null,
  source: "meta_lead_ads",
  amount: 2_500_000,
  note: "",
};

describe("spendSchema", () => {
  it("menerima biaya bulanan dan merapikan catatan kosong", () => {
    expect(spendSchema.parse(base)).toMatchObject({ amount: 2_500_000, note: null });
    expect(spendSchema.parse({ ...base, amount: "Rp 1.250.000", source: null }).amount).toBe(
      1_250_000,
    );
  });

  it("menolak bulan, jumlah, dan catatan yang salah", () => {
    const issues = (value: object) =>
      spendSchema.safeParse({ ...base, ...value }).error?.issues.map((issue) => issue.message);
    expect(issues({ month: "2026-13" })).toEqual(["Pilih bulan."]);
    expect(issues({ amount: Number.NaN })).toEqual(["Isi jumlah biaya."]);
    expect(issues({ amount: "" })).toEqual(["Isi jumlah biaya."]);
    expect(issues({ amount: 500 })).toEqual(["Biaya minimal Rp 1.000."]);
    expect(issues({ amount: 200_000_000_000 })).toEqual(["Biaya maksimal Rp 100 miliar."]);
    expect(issues({ note: "a".repeat(301) })).toEqual(["Catatan maksimal 300 huruf."]);
  });
});

describe("crmReportSchema", () => {
  it("membaca angka dari database", () => {
    const report = crmReportSchema.parse({
      slaMinutes: 30,
      totals: {
        leads: 3,
        closings: 1,
        revenue: "500000000",
        spend: 0,
        generalSpend: 0,
        commission: 0,
      },
      funnel: [{ stage: "baru", count: 3 }],
      lost: [],
      sources: [],
      response: {
        responded: 0,
        waiting: 0,
        unassigned: 0,
        withinSla: 0,
        medianMinutes: null,
        averageMinutes: null,
      },
      marketing: [],
      projects: [],
    });
    expect(report.totals.revenue).toBe(500_000_000);
  });
});
