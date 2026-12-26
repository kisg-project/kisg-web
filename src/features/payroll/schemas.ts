import { z } from "zod";
import { EMPLOYMENT_STATUSES } from "@/config/hr";
import {
  BPJS_PROGRAMS,
  PAYROLL_CALCS,
  PAYROLL_COMPONENT_KINDS,
  PAYROLL_LATE_MODES,
  PPH21_SCHEMES,
  PTKP_STATUSES,
  TER_CATEGORIES,
} from "@/config/payroll";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (message: string) => z.string({ error: message }).regex(DATE, message);
const int = (min: number, max: number, message: string) =>
  z.number({ error: message }).int(message).min(min, message).max(max, message);
const rupiah = (max: number, message: string) => int(0, max, message);
const percent = (min: number, max: number, message: string) =>
  z
    .number({ error: message })
    .min(min, message)
    .max(max, message)
    .refine((value) => Number.isInteger(Math.round(value * 100 * 1e6) / 1e6), message);

export const payrollSettingsSchema = z
  .object({
    periodStartDay: int(1, 28, "Pilih tanggal mulai periode."),
    payDay: int(1, 28, "Pilih tanggal gajian."),
    payNextMonth: z.boolean(),
    deductLate: z.boolean(),
    lateMode: z.enum(PAYROLL_LATE_MODES, { error: "Pilih cara potong terlambat." }),
    lateAmount: rupiah(10_000_000, "Potongan per kejadian 0 sampai Rp10.000.000."),
    deductEarlyLeave: z.boolean(),
    halfDayMinutes: int(30, 480, "Batas setengah hari 30 sampai 480 menit."),
    deductAbsent: z.boolean(),
    forgotClockOutPresent: z.boolean(),
    maxDeductionPercent: int(0, 100, "Batas potongan 0 sampai 100 persen."),
    lateReminderCount: int(0, 31, "Pengingat terlambat 0 sampai 31 kali."),
    bpjsEnabled: z.boolean(),
    pph21Enabled: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.deductLate && value.lateMode === "per_kejadian" && value.lateAmount === 0)
      ctx.addIssue({
        code: "custom",
        message: "Isi potongan per kejadian terlambat.",
        path: ["lateAmount"],
      });
  });
export type PayrollSettingsInput = z.infer<typeof payrollSettingsSchema>;

export const pph21SettingsSchema = z
  .object({
    jobCostPercent: percent(0, 100, "Biaya jabatan 0 sampai 100 persen."),
    jobCostAnnualMax: rupiah(1_000_000_000, "Isi batas biaya jabatan per tahun."),
    dailyFreeMax: rupiah(100_000_000, "Isi batas bebas pajak harian."),
    dailyRate: percent(0, 100, "Tarif harian 0 sampai 100 persen."),
    dailyMax: rupiah(100_000_000, "Isi batas atas penghasilan harian."),
  })
  .superRefine((value, ctx) => {
    if (value.dailyMax < value.dailyFreeMax)
      ctx.addIssue({
        code: "custom",
        message: "Batas atas harian harus lebih besar dari batas bebas pajak.",
        path: ["dailyMax"],
      });
  });
export type Pph21SettingsInput = z.infer<typeof pph21SettingsSchema>;

export const payrollComponentSchema = z
  .object({
    id: z.uuid().nullable(),
    name: z
      .string()
      .trim()
      .min(3, "Isi nama komponen 3 sampai 60 karakter.")
      .max(60, "Isi nama komponen 3 sampai 60 karakter."),
    kind: z.enum(PAYROLL_COMPONENT_KINDS, { error: "Pilih jenis komponen." }),
    calc: z.enum(PAYROLL_CALCS, { error: "Pilih cara hitung." }),
    defaultAmount: rupiah(10_000_000_000, "Isi nominal bawaan.").nullable(),
    defaultPercent: percent(0.01, 100, "Isi persen 0,01 sampai 100.").nullable(),
    taxable: z.boolean(),
    bpjsBase: z.boolean(),
    overtimeBase: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.calc === "persen_upah" && value.defaultPercent === null)
      ctx.addIssue({
        code: "custom",
        message: "Isi persen 0,01 sampai 100.",
        path: ["defaultPercent"],
      });
    if (value.calc !== "persen_upah" && value.defaultAmount === null)
      ctx.addIssue({ code: "custom", message: "Isi nominal bawaan.", path: ["defaultAmount"] });
    if (
      (value.bpjsBase || value.overtimeBase) &&
      !(value.kind === "tambahan" && value.calc === "tetap")
    )
      ctx.addIssue({
        code: "custom",
        message: "Dasar BPJS dan lembur hanya untuk tambahan tetap bulanan.",
        path: ["bpjsBase"],
      });
  });
export type PayrollComponentInput = z.infer<typeof payrollComponentSchema>;

export const payrollIdSchema = z.object({ id: z.uuid() });

export const employeeComponentSchema = z
  .object({
    userId: z.uuid(),
    componentId: z.uuid({ error: "Pilih komponen gaji." }),
    calc: z.enum(PAYROLL_CALCS),
    amount: rupiah(10_000_000_000, "Isi nominal komponen.").nullable(),
    percent: percent(0.01, 100, "Isi persen 0,01 sampai 100.").nullable(),
    effectiveFrom: date("Pilih tanggal berlaku."),
    note: z.string().trim().max(300, "Catatan paling panjang 300 karakter."),
  })
  .superRefine((value, ctx) => {
    if (value.calc === "persen_upah" && value.percent === null)
      ctx.addIssue({ code: "custom", message: "Isi persen 0,01 sampai 100.", path: ["percent"] });
    if (value.calc !== "persen_upah" && value.amount === null)
      ctx.addIssue({ code: "custom", message: "Isi nominal komponen.", path: ["amount"] });
    if (value.note.length > 0 && value.note.length < 3)
      ctx.addIssue({ code: "custom", message: "Catatan minimal 3 karakter.", path: ["note"] });
  });
export type EmployeeComponentInput = z.infer<typeof employeeComponentSchema>;

export const endEmployeeComponentSchema = z.object({
  id: z.uuid(),
  effectiveTo: date("Pilih tanggal berakhir."),
});

export const employeePayrollSettingsSchema = z.object({
  userId: z.uuid(),
  ptkpStatus: z.enum(PTKP_STATUSES, { error: "Pilih status PTKP." }),
  pph21: z.boolean(),
  bpjsKesehatan: z.boolean(),
  bpjsJht: z.boolean(),
  bpjsJp: z.boolean(),
  bpjsJkkJkm: z.boolean(),
});
export type EmployeePayrollSettingsInput = z.infer<typeof employeePayrollSettingsSchema>;

export const bpjsRateSchema = z.object({
  program: z.enum(BPJS_PROGRAMS, { error: "Pilih program BPJS." }),
  employerPercent: percent(0, 20, "Iuran perusahaan 0 sampai 20 persen."),
  employeePercent: percent(0, 20, "Iuran karyawan 0 sampai 20 persen."),
  wageCap: rupiah(1_000_000_000, "Batas upah harus lebih dari 0.")
    .refine((value) => value > 0, "Batas upah harus lebih dari 0.")
    .nullable(),
  effectiveFrom: date("Pilih tanggal mulai berlaku."),
  note: z
    .string()
    .trim()
    .max(200, "Dasar aturan paling panjang 200 karakter.")
    .refine((value) => value.length === 0 || value.length >= 3, "Dasar aturan minimal 3 karakter."),
});
export type BpjsRateInput = z.infer<typeof bpjsRateSchema>;

export const ptkpSchema = z.object({
  status: z.enum(PTKP_STATUSES),
  annualAmount: rupiah(1_000_000_000, "Isi PTKP per tahun."),
  category: z.enum(TER_CATEGORIES, { error: "Pilih kategori TER." }),
});
export type PtkpInput = z.infer<typeof ptkpSchema>;

const money = z.number().int();
const isoDate = z.string().regex(DATE);

export const draftInputsSchema = z.object({
  userId: z.uuid(),
  fullName: z.string(),
  nip: z.string(),
  positionName: z.string().nullable(),
  employmentStatus: z.enum(EMPLOYMENT_STATUSES),
  attendanceRequired: z.boolean(),
  exitOn: isoDate.nullable(),
  ptkpStatus: z.string(),
  terCategory: z.enum(TER_CATEGORIES),
  ptkpAnnual: money,
  pph21: z.boolean(),
  bpjsKesehatan: z.boolean(),
  bpjsJht: z.boolean(),
  bpjsJp: z.boolean(),
  bpjsJkkJkm: z.boolean(),
  bank: z
    .object({ name: z.string(), accountNumber: z.string(), accountName: z.string() })
    .nullable(),
  minutesPerDay: z.number().int().positive(),
  today: isoDate,
  days: z.array(
    z.object({
      date: isoDate,
      workday: z.boolean(),
      holiday: z.boolean(),
      employed: z.boolean(),
      contract: z.string().nullable(),
      baseSalary: money,
      fixedAllowance: money,
      attendance: z
        .object({
          lateMinutes: z.number().int(),
          earlyMinutes: z.number().int(),
          forgot: z.boolean(),
        })
        .nullable(),
      leave: z
        .object({ name: z.string(), paid: z.boolean(), half: z.enum(["pagi", "siang"]).nullable() })
        .nullable(),
    }),
  ),
  components: z.array(
    z.object({
      componentId: z.uuid(),
      name: z.string(),
      kind: z.enum(PAYROLL_COMPONENT_KINDS),
      calc: z.enum(PAYROLL_CALCS),
      amount: money.nullable(),
      percent: z.number().nullable(),
      taxable: z.boolean(),
      bpjsBase: z.boolean(),
      from: isoDate,
      to: isoDate.nullable(),
    }),
  ),
  overtime: z.array(
    z.object({
      number: z.string(),
      workDate: isoDate,
      paidMinutes: z.number().int(),
      weightedHours: z.number(),
      hourlyWage: money,
    }),
  ),
  ytd: z.object({
    months: z.number().int(),
    taxGross: money,
    taxPension: money,
    pph21: money,
  }),
  adjustments: z.array(z.object({ periodId: z.string(), label: z.string(), amount: money })),
  commissions: z
    .array(z.object({ payoutId: z.uuid(), label: z.string(), amount: money, paidOn: isoDate }))
    .default([]),
  loans: z
    .array(z.object({ id: z.uuid(), number: z.string(), installment: money, remaining: money }))
    .default([]),
});

export const draftInputsListSchema = z.array(draftInputsSchema);

const rate = z.object({
  employerPercent: z.number(),
  employeePercent: z.number(),
  wageCap: z.number().nullable(),
});

export const draftRulesSchema = z.object({
  month: z.number().int().min(1).max(12),
  settings: z.object({
    deductLate: z.boolean(),
    lateMode: z.enum(PAYROLL_LATE_MODES),
    lateAmount: money,
    deductEarlyLeave: z.boolean(),
    halfDayMinutes: z.number().int(),
    deductAbsent: z.boolean(),
    forgotClockOutPresent: z.boolean(),
    maxDeductionPercent: z.number(),
    bpjsEnabled: z.boolean(),
    pph21Enabled: z.boolean(),
    jobCostPercent: z.number(),
    jobCostAnnualMax: money,
    dailyFreeMax: money,
    dailyRate: z.number(),
    dailyMax: money,
  }),
  bpjs: z.object({
    kesehatan: rate.optional(),
    jht: rate.optional(),
    jp: rate.optional(),
    jkk: rate.optional(),
    jkm: rate.optional(),
  }),
  brackets: z.array(
    z.object({
      scheme: z.enum(PPH21_SCHEMES),
      lowerBound: money,
      upperBound: money.nullable(),
      rate: z.number(),
    }),
  ),
});

export const draftFactsSchema = z.object({
  workdays: z.number(),
  employedWorkdays: z.number(),
  presentDays: z.number(),
  pendingDays: z.number(),
  absentDays: z.number(),
  paidLeaveDays: z.number(),
  unpaidLeaveDays: z.number(),
  halfDays: z.number(),
  lateCount: z.number(),
  lateMinutes: z.number(),
  earlyCount: z.number(),
  earlyMinutes: z.number(),
  overtimeCount: z.number(),
  overtimeMinutes: z.number(),
  capped: z.boolean(),
  method: z.enum(["ter", "tahunan", "harian", "tidak"]),
});

export const createPayrollDraftSchema = z.object({
  year: int(2020, 2100, "Pilih bulan gaji."),
  month: int(1, 12, "Pilih bulan gaji."),
});
export type CreatePayrollDraftInput = z.infer<typeof createPayrollDraftSchema>;

const lineNote = z
  .string()
  .trim()
  .min(3, "Tulis alasan 3 sampai 300 karakter.")
  .max(300, "Tulis alasan 3 sampai 300 karakter.");

export const editPayrollLineSchema = z.object({
  slipId: z.uuid(),
  code: z.string().min(1).max(80),
  amount: rupiah(10_000_000_000, "Isi nominal 0 sampai Rp10.000.000.000."),
  note: lineNote,
});
export type EditPayrollLineInput = z.infer<typeof editPayrollLineSchema>;

export const payrollLineRefSchema = z.object({
  slipId: z.uuid(),
  code: z.string().min(1).max(80),
});

export const addPayrollLineSchema = z.object({
  slipId: z.uuid(),
  id: z.uuid(),
  kind: z.enum(["pendapatan", "potongan"], { error: "Pilih jenis baris." }),
  label: z
    .string()
    .trim()
    .min(2, "Isi nama baris 2 sampai 80 karakter.")
    .max(80, "Isi nama baris 2 sampai 80 karakter."),
  amount: rupiah(10_000_000_000, "Isi nominal 1 sampai Rp10.000.000.000.").refine(
    (value) => value > 0,
    "Isi nominal 1 sampai Rp10.000.000.000.",
  ),
  taxable: z.boolean(),
  note: lineNote,
});
export type AddPayrollLineInput = z.infer<typeof addPayrollLineSchema>;

export const requestLoanSchema = z
  .object({
    id: z.uuid(),
    userId: z.uuid({ error: "Pilih karyawan." }),
    amount: int(10_000, 1_000_000_000, "Nominal kasbon Rp10.000 sampai Rp1.000.000.000."),
    installment: int(
      10_000,
      1_000_000_000,
      "Cicilan per bulan minimal Rp10.000 dan tidak melebihi kasbon.",
    ),
    startMonth: date("Pilih bulan mulai potong."),
    purpose: z
      .string()
      .trim()
      .min(5, "Tulis keperluan kasbon 5 sampai 300 karakter.")
      .max(300, "Tulis keperluan kasbon 5 sampai 300 karakter."),
  })
  .superRefine((value, ctx) => {
    if (value.installment > value.amount)
      ctx.addIssue({
        code: "custom",
        message: "Cicilan per bulan minimal Rp10.000 dan tidak melebihi kasbon.",
        path: ["installment"],
      });
  });
export type RequestLoanInput = z.infer<typeof requestLoanSchema>;

export const closeLoanSchema = z.object({
  id: z.uuid(),
  status: z.enum(["dibatalkan", "lunas"]),
  note: z
    .string()
    .trim()
    .min(5, "Tulis alasan 5 sampai 300 karakter.")
    .max(300, "Tulis alasan 5 sampai 300 karakter."),
});
export type CloseLoanInput = z.infer<typeof closeLoanSchema>;

export const pph21BracketSchema = z
  .object({
    id: z.uuid().nullable(),
    scheme: z.enum(PPH21_SCHEMES, { error: "Pilih tabel tarif." }),
    lowerBound: rupiah(100_000_000_000, "Isi batas bawah."),
    upperBound: rupiah(100_000_000_000, "Isi batas atas atau kosongkan.").nullable(),
    rate: percent(0, 100, "Tarif 0 sampai 100 persen."),
  })
  .superRefine((value, ctx) => {
    if (value.upperBound !== null && value.upperBound < value.lowerBound)
      ctx.addIssue({
        code: "custom",
        message: "Batas atas harus sama atau lebih besar dari batas bawah.",
        path: ["upperBound"],
      });
  });
export type Pph21BracketInput = z.infer<typeof pph21BracketSchema>;
