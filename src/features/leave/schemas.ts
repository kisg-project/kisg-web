import { z } from "zod";
import { GENDERS } from "@/config/hr";
import {
  HOLIDAY_KINDS,
  LEAVE_ATTACHMENT_RULES,
  LEAVE_ATTACHMENT_TYPES,
  LEAVE_DAY_BASES,
  LEAVE_HALVES,
} from "@/config/leave";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (message: string) => z.string({ error: message }).regex(DATE, message);
const halfStep = (value: number) => Number.isInteger(value * 2);

export const leaveRequestSchema = z
  .object({
    id: z.uuid().nullable(),
    userId: z.uuid().nullable(),
    typeId: z.uuid({ error: "Pilih jenis cuti atau izin." }),
    startsOn: date("Pilih tanggal mulai."),
    endsOn: date("Pilih tanggal selesai."),
    half: z.enum(LEAVE_HALVES).nullable(),
    reason: z
      .string()
      .trim()
      .min(5, "Tulis alasan minimal 5 karakter.")
      .max(500, "Alasan paling panjang 500 karakter."),
    handover: z.string().trim().max(300, "Serah terima tugas paling panjang 300 karakter."),
    attachmentPath: z.string().max(200).nullable(),
    attachmentType: z.enum(LEAVE_ATTACHMENT_TYPES).nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.endsOn < value.startsOn)
      ctx.addIssue({
        code: "custom",
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
        path: ["endsOn"],
      });
    if (value.half && value.endsOn !== value.startsOn)
      ctx.addIssue({
        code: "custom",
        message: "Setengah hari hanya untuk satu tanggal.",
        path: ["half"],
      });
    if (value.handover.length > 0 && value.handover.length < 3)
      ctx.addIssue({
        code: "custom",
        message: "Serah terima tugas minimal 3 karakter.",
        path: ["handover"],
      });
    if ((value.attachmentPath === null) !== (value.attachmentType === null))
      ctx.addIssue({
        code: "custom",
        message: "Lampiran tidak lengkap. Unggah ulang.",
        path: ["attachment"],
      });
  });
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;

export const leaveIdSchema = z.object({ id: z.uuid() });

export const leaveCancelSchema = z.object({
  id: z.uuid(),
  note: z.string().trim().max(500, "Catatan paling panjang 500 karakter."),
});

export const leavePreviewSchema = z.object({
  typeId: z.uuid(),
  userId: z.uuid().nullable(),
  startsOn: z.string().regex(DATE),
  endsOn: z.string().regex(DATE),
  half: z.enum(LEAVE_HALVES).nullable(),
});

export const leaveAdjustSchema = z.object({
  userId: z.uuid({ error: "Pilih karyawan." }),
  days: z
    .number({ error: "Isi jumlah hari." })
    .refine((value) => value !== 0, "Jumlah hari tidak boleh 0.")
    .refine((value) => Math.abs(value) <= 60, "Paling banyak 60 hari.")
    .refine(halfStep, "Isi kelipatan 0,5 hari."),
  note: z
    .string()
    .trim()
    .min(5, "Tulis alasan minimal 5 karakter.")
    .max(300, "Alasan paling panjang 300 karakter."),
});

export const leaveSettingsSchema = z.object({
  annualDays: z
    .number({ error: "Isi hak cuti tahunan." })
    .min(0, "Hak cuti tidak boleh kurang dari 0.")
    .max(60, "Hak cuti paling banyak 60 hari.")
    .refine(halfStep, "Isi kelipatan 0,5 hari."),
  eligibleAfterMonths: z
    .number({ error: "Isi masa kerja." })
    .int("Isi bilangan bulat.")
    .min(0, "Masa kerja tidak boleh kurang dari 0.")
    .max(36, "Masa kerja paling lama 36 bulan."),
  prorateFirstYear: z.boolean(),
  carryOverMax: z
    .number({ error: "Isi sisa cuti yang dibawa." })
    .min(0, "Sisa cuti tidak boleh kurang dari 0.")
    .max(60, "Sisa cuti paling banyak 60 hari.")
    .refine(halfStep, "Isi kelipatan 0,5 hari."),
  carryOverExpiresMonth: z
    .number({ error: "Pilih bulan berakhir." })
    .int()
    .min(1, "Pilih bulan berakhir.")
    .max(12, "Pilih bulan berakhir."),
});
export type LeaveSettingsInput = z.infer<typeof leaveSettingsSchema>;

export const leaveTypeSchema = z
  .object({
    id: z.uuid().nullable(),
    name: z
      .string()
      .trim()
      .min(3, "Isi nama jenis minimal 3 karakter.")
      .max(60, "Nama jenis paling panjang 60 karakter."),
    description: z.string().trim().max(300, "Keterangan paling panjang 300 karakter."),
    usesBalance: z.boolean(),
    paid: z.boolean(),
    attachmentRule: z.enum(LEAVE_ATTACHMENT_RULES, { error: "Pilih aturan lampiran." }),
    dayBasis: z.enum(LEAVE_DAY_BASES, { error: "Pilih cara hitung hari." }),
    allowHalfDay: z.boolean(),
    minNoticeDays: z
      .number({ error: "Isi jumlah hari." })
      .int("Isi bilangan bulat.")
      .min(0, "Tidak boleh kurang dari 0.")
      .max(90, "Paling lama 90 hari."),
    maxDays: z
      .number()
      .int("Isi bilangan bulat.")
      .min(1, "Batas paling sedikit 1 hari.")
      .max(365, "Batas paling lama 365 hari.")
      .nullable(),
    gender: z.enum(GENDERS).nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.description.length > 0 && value.description.length < 3)
      ctx.addIssue({
        code: "custom",
        message: "Keterangan minimal 3 karakter.",
        path: ["description"],
      });
    if (value.dayBasis === "kalender" && value.allowHalfDay)
      ctx.addIssue({
        code: "custom",
        message: "Setengah hari hanya untuk jenis yang dihitung hari kerja.",
        path: ["allowHalfDay"],
      });
    if (value.dayBasis === "kalender" && value.usesBalance)
      ctx.addIssue({
        code: "custom",
        message: "Jenis yang memotong saldo dihitung hari kerja.",
        path: ["usesBalance"],
      });
  });
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

export const holidaySchema = z.object({
  date: date("Pilih tanggal libur."),
  name: z
    .string()
    .trim()
    .min(3, "Isi nama hari libur minimal 3 karakter.")
    .max(100, "Nama hari libur paling panjang 100 karakter."),
  kind: z.enum(HOLIDAY_KINDS, { error: "Pilih jenis hari libur." }),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export const holidayDateSchema = z.object({ date: z.string().regex(DATE) });
