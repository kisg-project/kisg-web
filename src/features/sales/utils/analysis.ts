import type { EmploymentType, PaymentMethod } from "@/config/sales";
import { annuityPayment } from "@/features/kpr/utils/calculate";
import { formatRupiah } from "@/lib/format";
import { minDownPayment } from "./offer";

export type AnalysisRecommendation = PaymentMethod | "belum_layak";

export interface AnalysisRules {
  maxRatioPercent: number;
  dpMinPercent: number;
  maxCashBertahapMonths: number;
  maxInhouseMonths: number;
}

export interface AnalysisInput {
  price: number;
  employment: EmploymentType;
  monthlyIncome: number;
  spouseIncome: number;
  otherIncome: number;
  existingInstallments: number;
  livingCost: number;
  dpCapacity: number;
  kprTenorYears: number;
  kprRatePercent: number;
}

export interface AnalysisResult {
  totalIncome: number;
  currentRatio: number;
  maxInstallment: number;
  minDownPayment: number;
  dpShortfall: number;
  kprLoan: number;
  kprInstallment: number;
  kprRatio: number;
  maxKprLoan: number;
  affordablePrice: number;
  remainingIncome: number;
  cashBertahapInstallment: number;
  inhouseInstallment: number;
  recommendation: AnalysisRecommendation;
  reasons: string[];
}

function ratio(part: number, whole: number): number {
  return whole > 0 ? Math.round((part * 10_000) / whole) / 100 : 0;
}

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

export function presentValue(payment: number, monthlyRate: number, months: number): number {
  if (payment <= 0 || months <= 0) return 0;
  if (monthlyRate === 0) return payment * months;
  return (payment * (1 - (1 + monthlyRate) ** -months)) / monthlyRate;
}

export function analyzeConsumer(input: AnalysisInput, rules: AnalysisRules): AnalysisResult {
  const totalIncome = input.monthlyIncome + input.spouseIncome + input.otherIncome;
  const maxInstallment = Math.max(
    0,
    Math.floor((totalIncome * rules.maxRatioPercent) / 100) - input.existingInstallments,
  );
  const minimum = minDownPayment(input.price, rules.dpMinPercent);
  const dpShortfall = Math.max(0, minimum - input.dpCapacity);
  const dpUsed = Math.min(Math.max(input.dpCapacity, minimum), input.price);
  const kprLoan = input.price - dpUsed;
  const monthlyRate = input.kprRatePercent / 100 / 12;
  const months = input.kprTenorYears * 12;
  const kprInstallment =
    kprLoan > 0 && months > 0 ? Math.round(annuityPayment(kprLoan, monthlyRate, months)) : 0;
  const kprRatio = ratio(input.existingInstallments + kprInstallment, totalIncome);
  const maxKprLoan = Math.floor(presentValue(maxInstallment, monthlyRate, months));
  const remainingIncome =
    totalIncome - input.livingCost - input.existingInstallments - kprInstallment;
  const cashBertahapInstallment = Math.ceil(input.price / rules.maxCashBertahapMonths);
  const inhouseInstallment = Math.ceil((input.price - dpUsed) / rules.maxInhouseMonths);

  const reasons: string[] = [];
  if (dpShortfall > 0) {
    reasons.push(
      `Uang muka kurang ${formatRupiah(dpShortfall)} dari minimal ${formatRupiah(minimum)}.`,
    );
  }
  if (kprRatio > rules.maxRatioPercent) {
    reasons.push(
      `Rasio cicilan KPR ${percent(kprRatio)} di atas batas ${percent(rules.maxRatioPercent)}.`,
    );
  }
  if (remainingIncome < 0) {
    reasons.push("Penghasilan tidak cukup untuk biaya hidup dan cicilan.");
  }
  if (input.employment === "lainnya") {
    reasons.push("KPR butuh bukti penghasilan tetap atau usaha.");
  }

  const kprOk =
    dpShortfall === 0 &&
    kprRatio <= rules.maxRatioPercent &&
    remainingIncome >= 0 &&
    input.employment !== "lainnya";
  const inhouseOk = dpShortfall === 0 && inhouseInstallment <= maxInstallment;
  const recommendation: AnalysisRecommendation =
    input.dpCapacity >= input.price
      ? "cash_keras"
      : cashBertahapInstallment <= maxInstallment
        ? "cash_bertahap"
        : kprOk
          ? "kpr"
          : inhouseOk
            ? "inhouse"
            : "belum_layak";

  return {
    totalIncome,
    currentRatio: ratio(input.existingInstallments, totalIncome),
    maxInstallment,
    minDownPayment: minimum,
    dpShortfall,
    kprLoan,
    kprInstallment,
    kprRatio,
    maxKprLoan,
    affordablePrice: maxKprLoan + input.dpCapacity,
    remainingIncome,
    cashBertahapInstallment,
    inhouseInstallment,
    recommendation,
    reasons: recommendation === "belum_layak" || recommendation === "inhouse" ? reasons : [],
  };
}
