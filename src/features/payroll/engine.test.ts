import { describe, expect, it } from "vitest";
import {
  attendanceEffect,
  computeSlip,
  minutesLabel,
  progressiveTax,
  terRate,
  type DraftDay,
  type DraftInputs,
  type DraftRules,
} from "./engine";

const BRACKETS: DraftRules["brackets"] = [
  { scheme: "A", lowerBound: 0, upperBound: 5_400_000, rate: 0 },
  { scheme: "A", lowerBound: 5_400_001, upperBound: 5_650_000, rate: 0.25 },
  { scheme: "A", lowerBound: 5_650_001, upperBound: 5_950_000, rate: 0.5 },
  { scheme: "A", lowerBound: 5_950_001, upperBound: 6_300_000, rate: 0.75 },
  { scheme: "A", lowerBound: 6_300_001, upperBound: 6_750_000, rate: 1 },
  { scheme: "A", lowerBound: 6_750_001, upperBound: 7_500_000, rate: 1.25 },
  { scheme: "A", lowerBound: 7_500_001, upperBound: 8_550_000, rate: 1.5 },
  { scheme: "A", lowerBound: 8_550_001, upperBound: 9_650_000, rate: 1.75 },
  { scheme: "A", lowerBound: 9_650_001, upperBound: 10_050_000, rate: 2 },
  { scheme: "B", lowerBound: 7_300_001, upperBound: 9_200_000, rate: 1 },
  { scheme: "C", lowerBound: 8_850_001, upperBound: 9_800_000, rate: 1.25 },
  { scheme: "pasal17", lowerBound: 0, upperBound: 60_000_000, rate: 5 },
  { scheme: "pasal17", lowerBound: 60_000_001, upperBound: 250_000_000, rate: 15 },
  { scheme: "pasal17", lowerBound: 250_000_001, upperBound: 500_000_000, rate: 25 },
  { scheme: "pasal17", lowerBound: 500_000_001, upperBound: 5_000_000_000, rate: 30 },
  { scheme: "pasal17", lowerBound: 5_000_000_001, upperBound: null, rate: 35 },
];

const SETTINGS: DraftRules["settings"] = {
  deductLate: true,
  lateMode: "per_menit",
  lateAmount: 0,
  deductEarlyLeave: true,
  halfDayMinutes: 240,
  deductAbsent: true,
  forgotClockOutPresent: true,
  maxDeductionPercent: 50,
  bpjsEnabled: true,
  pph21Enabled: true,
  jobCostPercent: 5,
  jobCostAnnualMax: 6_000_000,
  dailyFreeMax: 450_000,
  dailyRate: 0.5,
  dailyMax: 2_500_000,
};

const BPJS: DraftRules["bpjs"] = {
  kesehatan: { employerPercent: 4, employeePercent: 1, wageCap: 12_000_000 },
  jht: { employerPercent: 3.7, employeePercent: 2, wageCap: null },
  jp: { employerPercent: 2, employeePercent: 1, wageCap: 11_086_300 },
  jkk: { employerPercent: 0.24, employeePercent: 0, wageCap: null },
  jkm: { employerPercent: 0.3, employeePercent: 0, wageCap: null },
};

function rules(overrides: Partial<DraftRules> = {}): DraftRules {
  return { month: 1, settings: SETTINGS, bpjs: BPJS, brackets: BRACKETS, ...overrides };
}

function january(patch: (day: DraftDay, index: number) => Partial<DraftDay> = () => ({})) {
  return Array.from({ length: 31 }, (_, index) => {
    const date = `2025-01-${String(index + 1).padStart(2, "0")}`;
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const day: DraftDay = {
      date,
      workday: dow >= 1 && dow <= 5 && index !== 0,
      holiday: index === 0,
      employed: true,
      contract: "PK-2025-0001",
      baseSalary: 5_000_000,
      fixedAllowance: 750_000,
      attendance: { lateMinutes: 0, earlyMinutes: 0, forgot: false },
      leave: null,
    };
    if (!day.workday) day.attendance = null;
    return { ...day, ...patch(day, index) };
  });
}

function inputs(overrides: Partial<DraftInputs> = {}): DraftInputs {
  return {
    userId: "u1",
    fullName: "Budi",
    nip: "KIS-2025-0001",
    positionName: "Pengawas",
    employmentStatus: "tetap",
    attendanceRequired: true,
    exitOn: null,
    ptkpStatus: "TK/0",
    terCategory: "A",
    ptkpAnnual: 54_000_000,
    pph21: true,
    bpjsKesehatan: true,
    bpjsJht: true,
    bpjsJp: true,
    bpjsJkkJkm: true,
    bank: { name: "BCA", accountNumber: "1234567890", accountName: "Budi" },
    minutesPerDay: 480,
    today: "2025-02-10",
    days: january(),
    components: [],
    overtime: [],
    ytd: { months: 0, taxGross: 0, taxPension: 0, pph21: 0 },
    adjustments: [],
    commissions: [],
    loans: [],
    ...overrides,
  };
}

const amount = (result: ReturnType<typeof computeSlip>, code: string) =>
  result.lines.find((line) => line.code === code)?.amount;

describe("mesin gaji", () => {
  it("menghitung gaji penuh, BPJS, dan PPh 21 TER kategori A", () => {
    const result = computeSlip(rules(), inputs());
    expect(result.facts.workdays).toBe(22);
    expect(amount(result, "gaji_pokok")).toBe(5_000_000);
    expect(amount(result, "tunjangan_tetap")).toBe(750_000);
    expect(amount(result, "bpjs_kesehatan")).toBe(57_500);
    expect(amount(result, "bpjs_kesehatan_perusahaan")).toBe(230_000);
    expect(amount(result, "bpjs_jht")).toBe(115_000);
    expect(amount(result, "bpjs_jht_perusahaan")).toBe(212_750);
    expect(amount(result, "bpjs_jp")).toBe(57_500);
    expect(amount(result, "bpjs_jp_perusahaan")).toBe(115_000);
    expect(amount(result, "bpjs_jkk")).toBe(13_800);
    expect(amount(result, "bpjs_jkm")).toBe(17_250);
    expect(result.taxGross).toBe(6_011_050);
    expect(amount(result, "pph21")).toBe(45_082);
    expect(result.lines.find((line) => line.code === "pph21")?.source).toBe(
      "TER A 0,75% dari Rp 6.011.050",
    );
    expect(result.gross).toBe(5_750_000);
    expect(result.deductions).toBe(57_500 + 115_000 + 57_500 + 45_082);
    expect(result.net).toBe(5_474_918);
    expect(result.employerContributions).toBe(230_000 + 212_750 + 115_000 + 13_800 + 17_250);
    expect(result.taxPension).toBe(172_500);
    expect(result.warnings).toEqual([]);
  });

  it("memotong alpa sehari dan terlambat per menit dari upah harian", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        days: january((day) => {
          if (day.date === "2025-01-06") return { attendance: null };
          if (day.date === "2025-01-07")
            return { attendance: { lateMinutes: 20, earlyMinutes: 0, forgot: false } };
          if (day.date === "2025-01-08")
            return { attendance: { lateMinutes: 0, earlyMinutes: 30, forgot: false } };
          return {};
        }),
      }),
    );
    const daily = 5_750_000 / 22;
    expect(amount(result, "alpa")).toBe(Math.round(daily));
    expect(amount(result, "terlambat")).toBe(Math.round((20 * daily) / 480));
    expect(result.lines.find((line) => line.code === "terlambat")?.source).toBe(
      "Terlambat 1 kali, total 20 menit",
    );
    expect(amount(result, "pulang_awal")).toBe(Math.round((30 * daily) / 480));
    expect(result.facts.absentDays).toBe(1);
    expect(result.facts.presentDays).toBe(21);
    expect(attendanceEffect(result.lines)).toBe(
      -(Math.round(daily) + Math.round((20 * daily) / 480) + Math.round((30 * daily) / 480)),
    );
  });

  it("menghitung setengah hari kalau terlambat lebih dari 4 jam", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        days: january((day) =>
          day.date === "2025-01-09"
            ? { attendance: { lateMinutes: 250, earlyMinutes: 0, forgot: false } }
            : {},
        ),
      }),
    );
    expect(amount(result, "setengah_hari")).toBe(Math.round(5_750_000 / 22 / 2));
    expect(amount(result, "terlambat")).toBeUndefined();
  });

  it("membatasi potongan terlambat sampai 50 persen upah", () => {
    const result = computeSlip(
      rules({
        settings: {
          ...SETTINGS,
          lateMode: "per_kejadian",
          lateAmount: 1_000_000,
          bpjsEnabled: false,
          pph21Enabled: false,
        },
      }),
      inputs({
        days: january((day) =>
          day.workday ? { attendance: { lateMinutes: 10, earlyMinutes: 0, forgot: false } } : {},
        ),
      }),
    );
    expect(amount(result, "terlambat")).toBe(2_875_000);
    expect(result.facts.capped).toBe(true);
    expect(result.lines.find((line) => line.code === "terlambat")?.source).toContain(
      "dibatasi 50% upah (PP 36/2021)",
    );
  });

  it("memprorata karyawan baru dan kenaikan gaji di tengah periode", () => {
    const newcomer = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        days: january((day) =>
          day.date < "2025-01-17" ? { employed: false, contract: null, attendance: null } : {},
        ),
      }),
    );
    expect(newcomer.facts.employedWorkdays).toBe(11);
    expect(amount(newcomer, "gaji_pokok")).toBe(2_500_000);
    expect(newcomer.lines.find((line) => line.code === "gaji_pokok")?.source).toBe(
      "11 dari 22 hari kerja",
    );

    const raise = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        days: january((day) =>
          day.date < "2025-01-17"
            ? { baseSalary: 4_000_000, fixedAllowance: 0, contract: "PK-2025-0001" }
            : { baseSalary: 6_000_000, fixedAllowance: 0, contract: "PK-2025-0002" },
        ),
      }),
    );
    expect(amount(raise, "gaji_pokok")).toBe(5_000_000);
    expect(raise.lines.find((line) => line.code === "gaji_pokok")?.source).toBe(
      "Penuh 22 hari kerja, PK-2025-0001 11 hari, PK-2025-0002 11 hari",
    );
  });

  it("membayar uang makan per hari hadir, cuti dibayar tanpa potongan, izin tanpa upah dipotong", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        today: "2025-01-28",
        days: january((day) => {
          if (day.date === "2025-01-13")
            return { attendance: null, leave: { name: "Cuti tahunan", paid: true, half: null } };
          if (day.date === "2025-01-14")
            return { attendance: null, leave: { name: "Izin", paid: false, half: null } };
          if (day.date >= "2025-01-29") return { attendance: null };
          return {};
        }),
        components: [
          {
            componentId: "makan",
            name: "Uang makan",
            kind: "tambahan",
            calc: "per_hadir",
            amount: 30_000,
            percent: null,
            taxable: true,
            bpjsBase: false,
            from: "2025-01-01",
            to: null,
          },
        ],
      }),
    );
    expect(result.facts.paidLeaveDays).toBe(1);
    expect(result.facts.unpaidLeaveDays).toBe(1);
    expect(result.facts.pendingDays).toBe(3);
    expect(result.facts.presentDays).toBe(20);
    expect(amount(result, "komponen:makan")).toBe(600_000);
    expect(result.lines.find((line) => line.code === "komponen:makan")?.source).toBe(
      "20 hari hadir x Rp 30.000",
    );
    expect(amount(result, "izin_tanpa_upah")).toBe(Math.round(5_750_000 / 22));
    expect(amount(result, "alpa")).toBeUndefined();
  });

  it("memakai komponen persen dan komponen tetap yang ikut dasar BPJS", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, pph21Enabled: false } }),
      inputs({
        components: [
          {
            componentId: "jabatan",
            name: "Tunjangan jabatan",
            kind: "tambahan",
            calc: "tetap",
            amount: 1_000_000,
            percent: null,
            taxable: true,
            bpjsBase: true,
            from: "2024-12-01",
            to: null,
          },
          {
            componentId: "koperasi",
            name: "Koperasi",
            kind: "potongan",
            calc: "persen_upah",
            amount: null,
            percent: 2,
            taxable: false,
            bpjsBase: false,
            from: "2024-12-01",
            to: null,
          },
        ],
      }),
    );
    expect(amount(result, "komponen:jabatan")).toBe(1_000_000);
    expect(amount(result, "komponen:koperasi")).toBe(115_000);
    expect(amount(result, "bpjs_jht")).toBe(135_000);
  });

  it("menerapkan batas upah BPJS Kesehatan dan Jaminan Pensiun", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, pph21Enabled: false } }),
      inputs({ days: january(() => ({ baseSalary: 15_000_000, fixedAllowance: 0 })) }),
    );
    expect(amount(result, "bpjs_kesehatan")).toBe(120_000);
    expect(amount(result, "bpjs_kesehatan_perusahaan")).toBe(480_000);
    expect(amount(result, "bpjs_jp")).toBe(110_863);
    expect(amount(result, "bpjs_jp_perusahaan")).toBe(221_726);
    expect(amount(result, "bpjs_jht")).toBe(300_000);
  });

  it("menjumlah lembur dari pengajuan yang disetujui", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({
        overtime: [
          {
            number: "LBR-2025-0001",
            workDate: "2025-01-10",
            paidMinutes: 120,
            weightedHours: 3.5,
            hourlyWage: 33_236,
          },
          {
            number: "LBR-2025-0002",
            workDate: "2025-01-11",
            paidMinutes: 90,
            weightedHours: 3,
            hourlyWage: 33_236,
          },
        ],
      }),
    );
    expect(amount(result, "lembur")).toBe(116_326 + 99_708);
    expect(result.lines.find((line) => line.code === "lembur")?.source).toBe(
      "2 pengajuan, 3 jam 30 menit, 6,5 jam tertimbang",
    );
  });

  it("menghitung PPh 21 Desember dengan tarif pasal 17 setahun", () => {
    const december = rules({
      month: 12,
      bpjs: {
        jht: { employerPercent: 0, employeePercent: 2, wageCap: null },
        jp: { employerPercent: 0, employeePercent: 1, wageCap: null },
      },
    });
    const base = inputs({
      days: january(() => ({ baseSalary: 10_000_000, fixedAllowance: 0 })),
      ytd: { months: 11, taxGross: 110_000_000, taxPension: 3_300_000, pph21: 2_200_000 },
    });
    const result = computeSlip(december, base);
    expect(result.facts.method).toBe("tahunan");
    expect(result.taxGross).toBe(10_000_000);
    expect(amount(result, "pph21")).toBe(620_000);
    expect(result.lines.find((line) => line.code === "pph21")?.source).toBe(
      "Setahun 12 bulan: bruto Rp 120.000.000, PKP Rp 56.400.000, PPh Rp 2.820.000, sudah dipotong Rp 2.200.000",
    );

    const refund = computeSlip(december, { ...base, ytd: { ...base.ytd, pph21: 3_200_000 } });
    expect(amount(refund, "pph21")).toBeUndefined();
    expect(amount(refund, "pph21_kembali")).toBe(380_000);
    expect(refund.pph21).toBe(-380_000);
  });

  it("memakai perhitungan setahun di bulan terakhir karyawan keluar", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false } }),
      inputs({ exitOn: "2025-01-20" }),
    );
    expect(result.facts.method).toBe("tahunan");
  });

  it("tidak memotong PPh 21 pekerja harian di bawah batas harian", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false } }),
      inputs({ employmentStatus: "harian" }),
    );
    expect(result.facts.method).toBe("harian");
    expect(amount(result, "pph21")).toBeUndefined();
  });

  it("tidak menghitung absensi untuk akun yang tidak wajib absen", () => {
    const result = computeSlip(
      rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } }),
      inputs({ attendanceRequired: false, days: january(() => ({ attendance: null })) }),
    );
    expect(amount(result, "alpa")).toBeUndefined();
    expect(result.facts.presentDays).toBe(22);
  });

  it("menghitung lupa absen pulang sebagai tidak hadir kalau aturannya dimatikan", () => {
    const result = computeSlip(
      rules({
        settings: {
          ...SETTINGS,
          forgotClockOutPresent: false,
          bpjsEnabled: false,
          pph21Enabled: false,
        },
      }),
      inputs({
        days: january((day) =>
          day.date === "2025-01-15"
            ? { attendance: { lateMinutes: 0, earlyMinutes: 0, forgot: true } }
            : {},
        ),
      }),
    );
    expect(result.facts.absentDays).toBe(1);
    expect(result.lines.find((line) => line.code === "alpa")?.source).toBe(
      "1 hari tanpa absen dan tanpa izin, 1 hari lupa absen pulang",
    );
  });

  it("menerapkan ubahan baris, baris manual, dan penyesuaian periode lalu", () => {
    const base = inputs({
      days: january((day) => (day.date === "2025-01-06" ? { attendance: null } : {})),
      adjustments: [{ periodId: "p0", label: "Desember 2024", amount: -50_000 }],
    });
    const plain = computeSlip(rules(), base);
    const edited = computeSlip(rules(), base, [
      {
        code: "alpa",
        kind: "potongan",
        label: "Tidak hadir",
        amount: 0,
        note: "Sakit dengan surat dokter",
        taxable: true,
        manual: false,
      },
      {
        code: "manual:bonus",
        kind: "pendapatan",
        label: "Bonus proyek",
        amount: 500_000,
        note: "Serah terima blok A",
        taxable: true,
        manual: true,
      },
      {
        code: "pph21",
        kind: "potongan",
        label: "PPh 21",
        amount: 10_000,
        note: "Koreksi manual",
        taxable: false,
        manual: false,
      },
    ]);
    const alpa = edited.lines.find((line) => line.code === "alpa");
    expect(alpa?.amount).toBe(0);
    expect(alpa?.autoAmount).toBe(Math.round(5_750_000 / 22));
    expect(alpa?.note).toBe("Sakit dengan surat dokter");
    expect(amount(edited, "manual:bonus")).toBe(500_000);
    expect(edited.lines.find((line) => line.code === "manual:bonus")?.autoAmount).toBeNull();
    expect(amount(edited, "penyesuaian:p0")).toBe(50_000);
    expect(edited.lines.find((line) => line.code === "penyesuaian:p0")?.kind).toBe("potongan");
    expect(amount(edited, "pph21")).toBe(10_000);
    expect(edited.taxGross).toBe(plain.taxGross + Math.round(5_750_000 / 22) + 500_000);
    expect(edited.net).toBe(edited.gross - edited.deductions);
  });

  it("memberi peringatan rekening kosong dan tabel TER yang belum lengkap", () => {
    const result = computeSlip(
      rules({ brackets: BRACKETS.filter((row) => row.scheme !== "A") }),
      inputs({ bank: null }),
    );
    expect(result.warnings).toEqual([
      "Tabel TER kategori A belum mencakup Rp 6.011.050.",
      "Rekening belum diisi.",
    ]);
  });
});

describe("tarif PPh 21", () => {
  it("menghitung tarif pasal 17 berlapis", () => {
    expect(progressiveTax(BRACKETS, 0)).toBe(0);
    expect(progressiveTax(BRACKETS, 60_000_000)).toBe(3_000_000);
    expect(progressiveTax(BRACKETS, 100_000_000)).toBe(9_000_000);
    expect(progressiveTax(BRACKETS, 300_000_000)).toBe(44_000_000);
  });

  it("memasukkan komisi yang sudah ditransfer ke dasar PPh 21 tanpa membayar dua kali", () => {
    const result = computeSlip(
      rules(),
      inputs({
        commissions: [
          {
            payoutId: "p1",
            label: "BK-2025-0001 termin uang muka",
            amount: 1_500_000,
            paidOn: "2025-01-10",
          },
          {
            payoutId: "p2",
            label: "BK-2025-0002 termin akad",
            amount: 500_000,
            paidOn: "2025-01-20",
          },
        ],
      }),
    );
    expect(amount(result, "komisi")).toBe(2_000_000);
    expect(amount(result, "komisi_ditransfer")).toBe(2_000_000);
    expect(result.lines.find((line) => line.code === "komisi")?.source).toBe(
      "2 termin komisi ditransfer periode ini: BK-2025-0001 termin uang muka, BK-2025-0002 termin akad",
    );
    expect(result.taxGross).toBe(8_011_050);
    expect(amount(result, "pph21")).toBe(120_165);
    expect(result.net).toBe(5_474_918 + 45_082 - 120_165);
  });

  it("memotong cicilan kasbon sampai sisa dan tetap di bawah batas potongan", () => {
    const loans = [
      { id: "k1", number: "KSB-2025-0001", installment: 500_000, remaining: 300_000 },
      { id: "k2", number: "KSB-2025-0002", installment: 500_000, remaining: 2_000_000 },
    ];
    const plain = rules({ settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false } });
    const result = computeSlip(plain, inputs({ loans }));
    expect(amount(result, "kasbon:k1")).toBe(300_000);
    expect(amount(result, "kasbon:k2")).toBe(500_000);
    expect(result.lines.find((line) => line.code === "kasbon:k1")?.source).toBe(
      "Cicilan Rp 500.000, sisa Rp 0 setelah bulan ini",
    );
    expect(result.lines.find((line) => line.code === "kasbon:k1")?.label).toBe(
      "Kasbon KSB-2025-0001",
    );
    expect(result.taxGross).toBe(5_750_000);
    expect(result.net).toBe(5_750_000 - 800_000);

    const capped = computeSlip(
      rules({
        settings: { ...SETTINGS, bpjsEnabled: false, pph21Enabled: false, maxDeductionPercent: 10 },
      }),
      inputs({ loans }),
    );
    expect(amount(capped, "kasbon:k2")).toBe(275_000);
    expect(capped.facts.capped).toBe(true);
    expect(capped.lines.find((line) => line.code === "kasbon:k2")?.source).toBe(
      "Cicilan Rp 500.000, dibatasi 10% upah (PP 36/2021), sisa Rp 1.725.000 setelah bulan ini",
    );
  });

  it("mencari tarif TER sesuai kategori", () => {
    expect(terRate(BRACKETS, "A", 9_000_000)).toBe(1.75);
    expect(terRate(BRACKETS, "B", 9_000_000)).toBe(1);
    expect(terRate(BRACKETS, "C", 9_000_000)).toBe(1.25);
    expect(terRate(BRACKETS, "A", 50_000_000)).toBeNull();
  });

  it("menulis durasi dalam jam dan menit", () => {
    expect(minutesLabel(45)).toBe("45 menit");
    expect(minutesLabel(120)).toBe("2 jam");
    expect(minutesLabel(210)).toBe("3 jam 30 menit");
  });
});
