import { describe, expect, it } from "vitest";
import type { BpjsRate, PayrollComponent, Pph21Bracket } from "./types";
import {
  bracketGaps,
  bracketRate,
  componentDefaultLabel,
  componentFacts,
  currentBpjsRates,
  employeeComponentLabel,
  payrollPeriod,
  percentLabel,
  wageOf,
} from "./utils";

const component = (patch: Partial<PayrollComponent>): PayrollComponent => ({
  id: "c",
  systemKey: null,
  name: "Uang makan",
  kind: "tambahan",
  calc: "per_hadir",
  defaultAmount: 25000,
  defaultPercent: null,
  taxable: true,
  bpjsBase: false,
  overtimeBase: false,
  ...patch,
});

const bracket = (lowerBound: number, upperBound: number | null, rate: number): Pph21Bracket => ({
  id: String(lowerBound),
  scheme: "A",
  lowerBound,
  upperBound,
  rate,
});

describe("payrollPeriod", () => {
  it("memakai bulan kalender dan gajian tanggal 1 bulan berikutnya", () => {
    expect(payrollPeriod({ periodStartDay: 1, payDay: 1, payNextMonth: true }, 2027, 1)).toEqual({
      start: "2027-01-01",
      end: "2027-01-31",
      payOn: "2027-02-01",
    });
    expect(payrollPeriod({ periodStartDay: 1, payDay: 1, payNextMonth: true }, 2026, 12)).toEqual({
      start: "2026-12-01",
      end: "2026-12-31",
      payOn: "2027-01-01",
    });
  });

  it("memakai cut-off 21 sampai 20 dan gajian di bulan yang sama", () => {
    expect(payrollPeriod({ periodStartDay: 21, payDay: 25, payNextMonth: false }, 2027, 1)).toEqual(
      {
        start: "2026-12-21",
        end: "2027-01-20",
        payOn: "2027-01-25",
      },
    );
  });

  it("menghitung Februari kabisat", () => {
    expect(payrollPeriod({ periodStartDay: 1, payDay: 28, payNextMonth: false }, 2028, 2).end).toBe(
      "2028-02-29",
    );
  });
});

describe("tarif PPh 21", () => {
  const brackets = [
    bracket(0, 5_400_000, 0),
    bracket(5_400_001, 5_650_000, 0.25),
    bracket(5_650_001, null, 0.5),
  ];

  it("mencari tarif sesuai lapisan", () => {
    expect(bracketRate(brackets, "A", 5_400_000)).toBe(0);
    expect(bracketRate(brackets, "A", 5_400_001)).toBe(0.25);
    expect(bracketRate(brackets, "A", 900_000_000)).toBe(0.5);
    expect(bracketRate(brackets, "B", 1)).toBeNull();
  });

  it("tidak melaporkan masalah untuk tabel yang bersambung", () => {
    expect(bracketGaps(brackets, "A")).toEqual([]);
  });

  it("melaporkan celah, batas atas terakhir, dan tabel kosong", () => {
    expect(bracketGaps([bracket(100, 200, 0), bracket(300, 400, 1)], "A")).toEqual([
      "Lapisan pertama belum mulai dari Rp 0.",
      "Ada celah antara Rp 200 dan Rp 300.",
      "Lapisan terakhir perlu dibiarkan tanpa batas atas.",
    ]);
    expect(bracketGaps([bracket(0, null, 0), bracket(10, null, 1)], "A")).toEqual([
      "Lapisan Rp 0 belum punya batas atas.",
    ]);
    expect(bracketGaps([], "C")).toEqual(["Tabel masih kosong."]);
  });
});

describe("label komponen", () => {
  it("menampilkan nilai bawaan sesuai cara hitung", () => {
    expect(componentDefaultLabel(component({}))).toBe("Rp 25.000 per hari hadir");
    expect(componentDefaultLabel(component({ calc: "tetap", defaultAmount: 500_000 }))).toBe(
      "Rp 500.000 per bulan",
    );
    expect(componentDefaultLabel(component({ calc: "persen_upah", defaultPercent: 1.5 }))).toBe(
      "1,5% dari upah",
    );
    expect(componentDefaultLabel(component({ systemKey: "gaji_pokok" }))).toBe(
      "Dari kontrak kerja",
    );
  });

  it("menampilkan nilai komponen karyawan", () => {
    expect(employeeComponentLabel({ calc: "tetap", amount: 750_000, percent: null })).toBe(
      "Rp 750.000 per bulan",
    );
    expect(employeeComponentLabel({ calc: "per_hadir", amount: 30_000, percent: null })).toBe(
      "Rp 30.000 per hari hadir",
    );
    expect(employeeComponentLabel({ calc: "persen_upah", amount: null, percent: 2 })).toBe(
      "2% dari upah",
    );
  });

  it("merangkum sifat komponen", () => {
    expect(componentFacts(component({ calc: "tetap", bpjsBase: true, overtimeBase: true }))).toBe(
      "Tetap per bulan, Kena pajak, Dasar BPJS, Dasar lembur",
    );
    expect(componentFacts(component({ taxable: false }))).toBe("Per hari hadir, Tidak kena pajak");
  });

  it("menghitung upah dan persen", () => {
    expect(wageOf({ baseSalary: 5_000_000, fixedAllowance: 190_000 })).toBe(5_190_000);
    expect(wageOf(null)).toBe(0);
    expect(percentLabel(0.24)).toBe("0,24%");
  });
});

describe("currentBpjsRates", () => {
  const rate = (
    program: BpjsRate["program"],
    effectiveFrom: string,
    wageCap: number | null,
  ): BpjsRate => ({
    id: `${program}-${effectiveFrom}`,
    program,
    employerPercent: 2,
    employeePercent: 1,
    wageCap,
    effectiveFrom,
    note: null,
  });

  it("memilih tarif terakhir yang sudah berlaku", () => {
    const rates = [
      rate("jp", "2026-03-01", 11_086_300),
      rate("jp", "2026-01-01", 10_547_400),
      rate("jht", "2026-01-01", null),
    ];
    expect(currentBpjsRates(rates, "2026-02-15").get("jp")?.wageCap).toBe(10_547_400);
    expect(currentBpjsRates(rates, "2026-03-01").get("jp")?.wageCap).toBe(11_086_300);
    expect(currentBpjsRates(rates, "2025-12-31").size).toBe(0);
  });
});
