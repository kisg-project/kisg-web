import { z } from "zod";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const overtimeRequestSchema = z
  .object({
    id: z.uuid().nullable(),
    userId: z.uuid().nullable(),
    workDate: z.string({ error: "Pilih tanggal lembur." }).regex(DATE, "Pilih tanggal lembur."),
    startTime: z.string({ error: "Isi jam mulai." }).regex(TIME, "Isi jam mulai."),
    endTime: z.string({ error: "Isi jam selesai." }).regex(TIME, "Isi jam selesai."),
    reason: z
      .string()
      .trim()
      .min(5, "Tulis pekerjaan lembur minimal 5 karakter.")
      .max(500, "Pekerjaan lembur paling panjang 500 karakter."),
  })
  .superRefine((value, ctx) => {
    if (value.startTime === value.endTime)
      ctx.addIssue({
        code: "custom",
        message: "Jam selesai harus berbeda dari jam mulai.",
        path: ["endTime"],
      });
  });
export type OvertimeRequestInput = z.infer<typeof overtimeRequestSchema>;

export const overtimeCancelSchema = z.object({
  id: z.uuid(),
  note: z.string().trim().max(500, "Catatan paling panjang 500 karakter."),
});

const limit = (message: string, max: number) =>
  z.number({ error: message }).int(message).min(30, message).max(max, message);

export const overtimeSettingsSchema = z.object({
  workdayMaxMinutes: limit("Batas lembur hari kerja 30 menit sampai 12 jam.", 720),
  weeklyMaxMinutes: limit("Batas lembur seminggu 30 menit sampai 60 jam.", 3600),
  restDayMaxMinutes: limit("Batas lembur hari libur 30 menit sampai 12 jam.", 720),
  roundMinutes: z.union([z.literal(1), z.literal(15), z.literal(30), z.literal(60)], {
    error: "Pilih pembulatan jam lembur.",
  }),
  requestBefore: z.boolean(),
});
export type OvertimeSettingsInput = z.infer<typeof overtimeSettingsSchema>;
