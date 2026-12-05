import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  calculateOffer,
  minDownPayment,
  promoDiscount,
  type OfferInput,
  type OfferRules,
} from "./offer";

const RULES: OfferRules = {
  bookingFee: 5_000_000,
  dpMinPercent: 10,
  cashKerasDays: 30,
  maxCashBertahapMonths: 12,
  maxInhouseMonths: 36,
};
const TODAY = "2026-12-06";
const BASE: OfferInput = {
  method: "kpr",
  listPrice: 500_000_000,
  promo: null,
  downPayment: 50_000_000,
  months: 12,
  kprTenorYears: 15,
  kprRatePercent: 11,
};

function value(input: Partial<OfferInput>, rules: OfferRules = RULES) {
  const outcome = calculateOffer({ ...BASE, ...input }, rules, TODAY);
  if (!outcome.ok) throw new Error(outcome.message);
  return outcome.value;
}

function total(lines: { amount: number }[]): number {
  return lines.reduce((sum, line) => sum + line.amount, 0);
}

describe("tanggal penawaran", () => {
  it("menambah hari dan bulan dengan batas akhir bulan", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-11-15", 0)).toBe("2026-11-15");
  });
});

describe("promo dan uang muka", () => {
  it("menghitung potongan nominal dan persen tanpa melebihi harga", () => {
    expect(promoDiscount(500_000_000, null)).toBe(0);
    expect(
      promoDiscount(500_000_000, { kind: "persen", percent: 2.5, amount: null, endsOn: TODAY }),
    ).toBe(12_500_000);
    expect(
      promoDiscount(1_000, { kind: "nominal", amount: 5_000, percent: null, endsOn: TODAY }),
    ).toBe(1_000);
    expect(
      promoDiscount(1_000, { kind: "persen", amount: null, percent: null, endsOn: TODAY }),
    ).toBe(0);
  });

  it("uang muka minimal dibulatkan ke atas", () => {
    expect(minDownPayment(485_000_001, 10)).toBe(48_500_001);
  });
});

describe("simulasi per cara bayar", () => {
  it("cash keras: booking fee lalu pelunasan sesuai batas hari", () => {
    const result = value({ method: "cash_keras" });
    expect(result.lines).toEqual([
      { kind: "booking_fee", label: "Booking fee", amount: 5_000_000, dueDate: TODAY },
      { kind: "pelunasan", label: "Pelunasan", amount: 495_000_000, dueDate: "2027-01-05" },
    ]);
    expect(result.monthlyEstimate).toBeNull();
    expect(result.validUntil).toBe("2026-12-20");
  });

  it("cash bertahap: sisa dibagi rata, angsuran terakhir menampung sisa", () => {
    const result = value({ method: "cash_bertahap", months: 7, listPrice: 500_000_003 });
    const angsuran = result.lines.filter((line) => line.kind === "angsuran");
    expect(angsuran).toHaveLength(7);
    expect(angsuran[0]).toMatchObject({ amount: 70_714_286, dueDate: "2027-01-05" });
    expect(angsuran[6]?.amount).toBe(495_000_003 - 70_714_286 * 6);
    expect(angsuran[6]?.dueDate).toBe("2027-07-05");
    expect(total(result.lines)).toBe(500_000_003);
    expect(result.monthlyEstimate).toBe(70_714_286);
  });

  it("cash bertahap menolak bulan di atas batas", () => {
    expect(calculateOffer({ ...BASE, method: "cash_bertahap", months: 13 }, RULES, TODAY)).toEqual({
      ok: false,
      field: "months",
      message: "Cash bertahap 1 sampai 12 bulan.",
    });
  });

  it("KPR: uang muka dikurangi booking fee, sisa dicairkan bank, angsuran anuitas", () => {
    const result = value({
      promo: { kind: "nominal", amount: 15_000_000, percent: null, endsOn: "2026-12-10" },
      downPayment: 48_500_000,
    });
    expect(result.finalPrice).toBe(485_000_000);
    expect(result.lines).toEqual([
      { kind: "booking_fee", label: "Booking fee", amount: 5_000_000, dueDate: TODAY },
      { kind: "uang_muka", label: "Uang muka", amount: 43_500_000, dueDate: "2027-01-05" },
      { kind: "pencairan_kpr", label: "Pencairan KPR bank", amount: 436_500_000, dueDate: null },
    ]);
    expect(result.loanAmount).toBe(436_500_000);
    expect(result.monthlyEstimate).toBe(4_961_246);
    expect(result.validUntil).toBe("2026-12-10");
  });

  it("KPR tanpa sisa pinjaman dan bunga nol", () => {
    expect(value({ downPayment: 500_000_000 }).monthlyEstimate).toBe(0);
    expect(value({ kprRatePercent: 0, kprTenorYears: 10 }).monthlyEstimate).toBe(3_750_000);
  });

  it("KPR menolak uang muka, tenor, dan bunga yang tidak sesuai", () => {
    const check = (input: Partial<OfferInput>) => {
      const outcome = calculateOffer({ ...BASE, ...input }, RULES, TODAY);
      return outcome.ok ? null : outcome.field;
    };
    expect(check({ downPayment: 49_999_999 })).toBe("downPayment");
    expect(check({ downPayment: 600_000_000 })).toBe("downPayment");
    expect(check({ kprTenorYears: 31 })).toBe("kprTenorYears");
    expect(check({ kprRatePercent: -1 })).toBe("kprRatePercent");
  });

  it("inhouse: angsuran mulai sebulan setelah uang muka", () => {
    const result = value({ method: "inhouse", months: 24, downPayment: 100_000_000 });
    const angsuran = result.lines.filter((line) => line.kind === "angsuran");
    expect(angsuran).toHaveLength(24);
    expect(angsuran[0]?.dueDate).toBe("2027-02-05");
    expect(total(result.lines)).toBe(500_000_000);
    expect(result.monthlyEstimate).toBe(16_666_666);
  });

  it("inhouse lunas dengan uang muka penuh dan menolak bulan berlebih", () => {
    expect(value({ method: "inhouse", downPayment: 500_000_000 }).lines).toHaveLength(2);
    const outcome = calculateOffer({ ...BASE, method: "inhouse", months: 40 }, RULES, TODAY);
    expect(outcome.ok ? null : outcome.message).toBe("Cicilan inhouse 1 sampai 36 bulan.");
  });

  it("tanpa booking fee tidak ada baris booking fee", () => {
    const result = value({ method: "cash_keras" }, { ...RULES, bookingFee: 0 });
    expect(result.lines).toEqual([
      { kind: "pelunasan", label: "Pelunasan", amount: 500_000_000, dueDate: "2027-01-05" },
    ]);
  });

  it("menolak harga kosong dan harga di bawah booking fee", () => {
    expect(calculateOffer({ ...BASE, listPrice: 0 }, RULES, TODAY)).toMatchObject({ ok: false });
    expect(
      calculateOffer({ ...BASE, listPrice: 4_000_000, method: "cash_keras" }, RULES, TODAY),
    ).toMatchObject({ ok: false, field: null });
  });
});
