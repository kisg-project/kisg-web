import { z } from "zod";
import { EMPLOYMENT_STATUSES } from "@/config/hr";
import { INTERVIEW_MODES, INTERVIEW_RESULTS, MANUAL_STAGES } from "@/config/recruitment";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const date = (message: string) => z.string().regex(DATE, message);
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || null);

export const moveApplicationSchema = z
  .object({
    applicationId: z.uuid(),
    status: z.enum(MANUAL_STAGES, "Pilih tahap."),
    note: optionalText(500, "Catatan maksimal 500 karakter."),
    sendEmail: z.boolean(),
  })
  .refine((value) => value.status !== "ditolak" || (value.note?.length ?? 0) >= 3, {
    path: ["note"],
    message: "Tulis alasan penolakan.",
  });
export type MoveApplicationInput = z.input<typeof moveApplicationSchema>;

export const interviewSchema = z
  .object({
    applicationId: z.uuid(),
    date: date("Isi tanggal wawancara."),
    time: z.string().regex(TIME, "Isi jam wawancara."),
    durationMinutes: z
      .number("Isi durasi.")
      .int()
      .min(15, "Durasi minimal 15 menit.")
      .max(480, "Durasi maksimal 8 jam."),
    mode: z.enum(INTERVIEW_MODES, "Pilih cara wawancara."),
    location: z
      .string()
      .trim()
      .min(2, "Isi alamat atau tautan wawancara.")
      .max(300, "Maksimal 300 karakter."),
    interviewerId: z.uuid("Pilih pewawancara."),
    sendEmail: z.boolean(),
  })
  .transform((value) => ({ ...value, scheduledAt: `${value.date}T${value.time}:00+07:00` }));
export type InterviewInput = z.input<typeof interviewSchema>;

export const interviewIdSchema = z.object({ interviewId: z.uuid() });

export const scoreInterviewSchema = z.object({
  interviewId: z.uuid(),
  score: z.number("Pilih nilai.").int().min(1, "Pilih nilai.").max(5, "Pilih nilai."),
  result: z.enum(INTERVIEW_RESULTS, "Pilih hasil wawancara."),
  notes: optionalText(2000, "Catatan maksimal 2.000 karakter."),
});
export type ScoreInterviewInput = z.input<typeof scoreInterviewSchema>;

const NEEDS_END = ["kontrak", "percobaan", "magang"];

export const offerSchema = z
  .object({
    applicationId: z.uuid(),
    positionTitle: z
      .string()
      .trim()
      .min(2, "Isi jabatan yang ditawarkan.")
      .max(120, "Jabatan maksimal 120 karakter."),
    department: optionalText(80, "Departemen maksimal 80 karakter."),
    employmentStatus: z.enum(EMPLOYMENT_STATUSES, "Pilih status kerja."),
    startOn: date("Isi tanggal mulai kerja."),
    endsOn: z
      .string()
      .optional()
      .transform((value) => value || null)
      .pipe(z.string().regex(DATE, "Isi tanggal berakhir.").nullable()),
    monthlySalary: z
      .number("Isi gaji per bulan.")
      .int("Gaji tanpa desimal.")
      .positive("Isi gaji per bulan.")
      .max(1_000_000_000, "Gaji terlalu besar."),
    validUntil: date("Isi batas jawaban."),
    notes: optionalText(1000, "Catatan maksimal 1.000 karakter."),
    sendEmail: z.boolean(),
  })
  .superRefine((value, context) => {
    if (NEEDS_END.includes(value.employmentStatus) && !value.endsOn) {
      context.addIssue({ code: "custom", path: ["endsOn"], message: "Isi tanggal berakhir." });
    }
    if (value.employmentStatus === "tetap" && value.endsOn) {
      context.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Karyawan tetap tidak punya tanggal berakhir.",
      });
    }
    if (value.endsOn && value.endsOn <= value.startOn) {
      context.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Tanggal berakhir harus setelah tanggal mulai.",
      });
    }
  });
export type OfferInput = z.input<typeof offerSchema>;
