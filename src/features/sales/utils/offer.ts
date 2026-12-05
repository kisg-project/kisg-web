import type { PaymentMethod, ScheduleKind } from "@/config/sales";
import { annuityPayment } from "@/features/kpr/utils/calculate";

export const OFFER_VALID_DAYS = 14;

export interface OfferRules {
  bookingFee: number;
  dpMinPercent: number;
  cashKerasDays: number;
  maxCashBertahapMonths: number;
  maxInhouseMonths: number;
}

export interface OfferPromo {
  kind: "nominal" | "persen";
  amount: number | null;
  percent: number | null;
  endsOn: string;
}

export interface OfferInput {
  method: PaymentMethod;
  listPrice: number;
  promo: OfferPromo | null;
  downPayment: number;
  months: number;
  kprTenorYears: number;
  kprRatePercent: number;
}

export interface OfferLine {
  kind: ScheduleKind;
  label: string;
  amount: number;
  dueDate: string | null;
}

export interface OfferCalculation {
  listPrice: number;
  discount: number;
  finalPrice: number;
  bookingFee: number;
  downPayment: number;
  loanAmount: number;
  months: number | null;
  kprTenorYears: number | null;
  kprRatePercent: number | null;
  monthlyEstimate: number | null;
  validUntil: string;
  lines: OfferLine[];
}

export type OfferField = "downPayment" | "months" | "kprTenorYears" | "kprRatePercent";

export type OfferOutcome =
  { ok: true; value: OfferCalculation } | { ok: false; field: OfferField | null; message: string };

function parse(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

export function addMonths(day: string, months: number): string {
  const date = parse(day);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), last));
  return iso(target);
}

export function promoDiscount(listPrice: number, promo: OfferPromo | null): number {
  if (!promo) return 0;
  const value =
    promo.kind === "nominal"
      ? (promo.amount ?? 0)
      : Math.round((listPrice * (promo.percent ?? 0)) / 100);
  return Math.min(Math.max(value, 0), listPrice);
}

export function minDownPayment(finalPrice: number, dpMinPercent: number): number {
  return Math.ceil((finalPrice * dpMinPercent) / 100);
}

function installments(
  rest: number,
  months: number,
  start: string,
  offset: number,
): { lines: OfferLine[]; each: number } {
  const each = Math.floor(rest / months);
  const lines = Array.from({ length: months }, (_, index): OfferLine => {
    const seq = index + 1;
    return {
      kind: "angsuran",
      label: `Angsuran ${String(seq)}`,
      amount: seq === months ? rest - each * (months - 1) : each,
      dueDate: addMonths(start, seq - offset),
    };
  });
  return { lines, each };
}

export function calculateOffer(input: OfferInput, rules: OfferRules, today: string): OfferOutcome {
  if (!Number.isFinite(input.listPrice) || input.listPrice <= 0) {
    return { ok: false, field: null, message: "Harga unit belum diisi." };
  }
  const discount = promoDiscount(input.listPrice, input.promo);
  const finalPrice = input.listPrice - discount;
  if (finalPrice <= rules.bookingFee) {
    return { ok: false, field: null, message: "Harga setelah promo harus di atas booking fee." };
  }
  const start = addDays(today, 30);
  const validUntil = [addDays(today, OFFER_VALID_DAYS), input.promo?.endsOn]
    .filter((value): value is string => Boolean(value))
    .sort()[0] as string;
  const lines: OfferLine[] = [];
  if (rules.bookingFee > 0) {
    lines.push({
      kind: "booking_fee",
      label: "Booking fee",
      amount: rules.bookingFee,
      dueDate: today,
    });
  }
  const base = {
    listPrice: input.listPrice,
    discount,
    finalPrice,
    bookingFee: rules.bookingFee,
    validUntil,
  };

  if (input.method === "cash_keras") {
    lines.push({
      kind: "pelunasan",
      label: "Pelunasan",
      amount: finalPrice - rules.bookingFee,
      dueDate: addDays(today, rules.cashKerasDays),
    });
    return {
      ok: true,
      value: {
        ...base,
        downPayment: 0,
        loanAmount: 0,
        months: null,
        kprTenorYears: null,
        kprRatePercent: null,
        monthlyEstimate: null,
        lines,
      },
    };
  }

  if (input.method === "cash_bertahap") {
    if (
      !Number.isInteger(input.months) ||
      input.months < 1 ||
      input.months > rules.maxCashBertahapMonths
    ) {
      return {
        ok: false,
        field: "months",
        message: `Cash bertahap 1 sampai ${String(rules.maxCashBertahapMonths)} bulan.`,
      };
    }
    const plan = installments(finalPrice - rules.bookingFee, input.months, start, 1);
    return {
      ok: true,
      value: {
        ...base,
        downPayment: 0,
        loanAmount: 0,
        months: input.months,
        kprTenorYears: null,
        kprRatePercent: null,
        monthlyEstimate: plan.each,
        lines: [...lines, ...plan.lines],
      },
    };
  }

  const minimum = minDownPayment(finalPrice, rules.dpMinPercent);
  if (
    !Number.isInteger(input.downPayment) ||
    input.downPayment < minimum ||
    input.downPayment > finalPrice
  ) {
    return {
      ok: false,
      field: "downPayment",
      message: `Uang muka minimal ${String(rules.dpMinPercent).replace(".", ",")}% dari harga, dan tidak melebihi harga.`,
    };
  }
  if (input.downPayment > rules.bookingFee) {
    lines.push({
      kind: "uang_muka",
      label: "Uang muka",
      amount: input.downPayment - rules.bookingFee,
      dueDate: start,
    });
  }
  const rest = finalPrice - Math.max(input.downPayment, rules.bookingFee);

  if (input.method === "kpr") {
    if (
      !Number.isInteger(input.kprTenorYears) ||
      input.kprTenorYears < 1 ||
      input.kprTenorYears > 30
    ) {
      return { ok: false, field: "kprTenorYears", message: "Tenor KPR 1 sampai 30 tahun." };
    }
    if (
      !Number.isFinite(input.kprRatePercent) ||
      input.kprRatePercent < 0 ||
      input.kprRatePercent > 30
    ) {
      return { ok: false, field: "kprRatePercent", message: "Bunga KPR 0 sampai 30 persen." };
    }
    if (rest > 0) {
      lines.push({
        kind: "pencairan_kpr",
        label: "Pencairan KPR bank",
        amount: rest,
        dueDate: null,
      });
    }
    return {
      ok: true,
      value: {
        ...base,
        downPayment: input.downPayment,
        loanAmount: rest,
        months: null,
        kprTenorYears: input.kprTenorYears,
        kprRatePercent: input.kprRatePercent,
        monthlyEstimate:
          rest > 0
            ? Math.round(
                annuityPayment(rest, input.kprRatePercent / 100 / 12, input.kprTenorYears * 12),
              )
            : 0,
        lines,
      },
    };
  }

  if (
    !Number.isInteger(input.months) ||
    input.months < 1 ||
    input.months > rules.maxInhouseMonths
  ) {
    return {
      ok: false,
      field: "months",
      message: `Cicilan inhouse 1 sampai ${String(rules.maxInhouseMonths)} bulan.`,
    };
  }
  const plan = rest > 0 ? installments(rest, input.months, start, 0) : { lines: [], each: 0 };
  return {
    ok: true,
    value: {
      ...base,
      downPayment: input.downPayment,
      loanAmount: rest,
      months: input.months,
      kprTenorYears: null,
      kprRatePercent: null,
      monthlyEstimate: plan.each,
      lines: [...lines, ...plan.lines],
    },
  };
}
