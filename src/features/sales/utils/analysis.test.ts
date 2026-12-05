import { describe, expect, it } from "vitest";
import { annuityPayment } from "@/features/kpr/utils/calculate";
import { analyzeConsumer, presentValue, type AnalysisInput, type AnalysisRules } from "./analysis";

const RULES: AnalysisRules = {
  maxRatioPercent: 35,
  dpMinPercent: 10,
  maxCashBertahapMonths: 12,
  maxInhouseMonths: 36,
};
const BASE: AnalysisInput = {
  price: 500_000_000,
  employment: "karyawan_tetap",
  monthlyIncome: 20_000_000,
  spouseIncome: 0,
  otherIncome: 0,
  existingInstallments: 2_000_000,
  livingCost: 5_000_000,
  dpCapacity: 60_000_000,
  kprTenorYears: 15,
  kprRatePercent: 0,
};

function run(input: Partial<AnalysisInput>) {
  return analyzeConsumer({ ...BASE, ...input }, RULES);
}

describe("nilai sekarang cicilan", () => {
  it("kebalikan dari angsuran anuitas", () => {
    const rate = 0.11 / 12;
    expect(presentValue(annuityPayment(100_000_000, rate, 180), rate, 180)).toBeCloseTo(
      100_000_000,
      0,
    );
    expect(presentValue(1_000_000, 0, 12)).toBe(12_000_000);
    expect(presentValue(0, rate, 12)).toBe(0);
  });
});

describe("analisa konsumen", () => {
  it("KPR layak bila uang muka cukup dan rasio di bawah batas", () => {
    expect(run({})).toEqual({
      totalIncome: 20_000_000,
      currentRatio: 10,
      maxInstallment: 5_000_000,
      minDownPayment: 50_000_000,
      dpShortfall: 0,
      kprLoan: 440_000_000,
      kprInstallment: 2_444_444,
      kprRatio: 22.22,
      maxKprLoan: 900_000_000,
      affordablePrice: 960_000_000,
      remainingIncome: 10_555_556,
      cashBertahapInstallment: 41_666_667,
      inhouseInstallment: 12_222_223,
      recommendation: "kpr",
      reasons: [],
    });
  });

  it("uang muka setara harga menyarankan cash keras", () => {
    expect(run({ dpCapacity: 600_000_000 })).toMatchObject({
      recommendation: "cash_keras",
      kprLoan: 0,
      kprInstallment: 0,
    });
  });

  it("penghasilan besar menyarankan cash bertahap", () => {
    expect(run({ monthlyIncome: 100_000_000, spouseIncome: 100_000_000 }).recommendation).toBe(
      "cash_bertahap",
    );
  });

  it("tanpa bukti penghasilan diarahkan ke inhouse bila cicilannya masuk", () => {
    const result = run({
      price: 300_000_000,
      employment: "lainnya",
      monthlyIncome: 30_000_000,
      existingInstallments: 0,
    });
    expect(result.recommendation).toBe("inhouse");
    expect(result.inhouseInstallment).toBe(6_666_667);
    expect(result.reasons).toEqual(["KPR butuh bukti penghasilan tetap atau usaha."]);
  });

  it("uang muka kurang membuat belum layak dengan alasan", () => {
    const result = run({ dpCapacity: 10_000_000 });
    expect(result.recommendation).toBe("belum_layak");
    expect(result.dpShortfall).toBe(40_000_000);
    expect(result.reasons).toEqual(["Uang muka kurang Rp 40.000.000 dari minimal Rp 50.000.000."]);
  });

  it("rasio dan sisa penghasilan di atas batas ikut menjadi alasan", () => {
    const result = run({ monthlyIncome: 10_000_000, existingInstallments: 3_000_000 });
    expect(result.recommendation).toBe("belum_layak");
    expect(result.maxInstallment).toBe(500_000);
    expect(result.reasons).toEqual([
      "Rasio cicilan KPR 54,44% di atas batas 35%.",
      "Penghasilan tidak cukup untuk biaya hidup dan cicilan.",
    ]);
  });

  it("cicilan berjalan melebihi batas membuat kemampuan cicilan nol", () => {
    const result = run({ existingInstallments: 9_000_000 });
    expect(result.maxInstallment).toBe(0);
    expect(result.maxKprLoan).toBe(0);
    expect(result.affordablePrice).toBe(60_000_000);
  });

  it("tanpa penghasilan rasio dianggap nol", () => {
    expect(run({ monthlyIncome: 0, existingInstallments: 0 }).currentRatio).toBe(0);
  });
});
