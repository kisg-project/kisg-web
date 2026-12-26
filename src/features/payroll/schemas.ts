import { z } from "zod";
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
