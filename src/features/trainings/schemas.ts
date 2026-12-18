import { z } from "zod";
import {
  TRAINING_ATTENDANCES,
  TRAINING_KINDS,
  TRAINING_MAX_COST,
  TRAINING_MAX_PARTICIPANTS,
  TRAINING_RESULTS,
} from "@/config/trainings";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const optionalText = (max: number, min: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .refine((value) => value === "" || value.length >= min, message);

const trainingFields = {
  title: z
    .string()
    .trim()
    .min(3, "Isi nama pelatihan minimal 3 karakter.")
    .max(120, "Nama pelatihan paling panjang 120 karakter."),
  kind: z.enum(TRAINING_KINDS, { error: "Pilih jenis pelatihan." }),
  organizer: z
    .string()
    .trim()
    .min(2, "Isi penyelenggara minimal 2 karakter.")
    .max(120, "Penyelenggara paling panjang 120 karakter."),
  location: optionalText(160, 2, "Isi tempat 2 sampai 160 karakter, atau kosongkan."),
  startsOn: z.string().regex(DATE, "Pilih tanggal mulai."),
  endsOn: z.string().regex(DATE, "Pilih tanggal selesai."),
  cost: z
    .number({ error: "Isi biaya dengan angka." })
    .int("Isi biaya dengan angka.")
    .min(0, "Biaya tidak boleh minus.")
    .max(TRAINING_MAX_COST, "Biaya paling besar Rp 1 miliar."),
};

const datesInOrder = (value: { startsOn: string; endsOn: string }) =>
  value.endsOn >= value.startsOn;
const DATE_ORDER = {
  message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  path: ["endsOn"],
};

export const trainingProgramSchema = z
  .object({
    id: z.uuid().nullable().optional(),
    ...trainingFields,
    description: z.string().trim().max(1000, "Keterangan paling panjang 1.000 karakter."),
    certificateTypeId: z.uuid().nullable(),
  })
  .refine(datesInOrder, DATE_ORDER);
export type TrainingProgramInput = z.infer<typeof trainingProgramSchema>;

export const trainingRequestSchema = z
  .object({
    ...trainingFields,
    reason: z
      .string()
      .trim()
      .min(10, "Tulis alasan dan manfaat pelatihan minimal 10 karakter.")
      .max(500, "Alasan paling panjang 500 karakter."),
  })
  .refine(datesInOrder, DATE_ORDER);
export type TrainingRequestInput = z.infer<typeof trainingRequestSchema>;

export const trainingParticipantsSchema = z.object({
  programId: z.uuid(),
  userIds: z
    .array(z.uuid())
    .max(
      TRAINING_MAX_PARTICIPANTS,
      `Peserta paling banyak ${String(TRAINING_MAX_PARTICIPANTS)} orang per pelatihan.`,
    ),
});

export const trainingResultSchema = z
  .object({
    participantId: z.uuid(),
    attendance: z.enum(TRAINING_ATTENDANCES, { error: "Pilih kehadiran." }),
    result: z.enum(TRAINING_RESULTS).nullable(),
    score: z
      .number({ error: "Isi nilai dengan angka." })
      .min(0, "Nilai antara 0 dan 100.")
      .max(100, "Nilai antara 0 dan 100.")
      .nullable(),
    note: z.string().trim().max(500, "Catatan paling panjang 500 karakter."),
  })
  .refine((value) => value.attendance === "hadir" || (!value.result && value.score === null), {
    message: "Hasil hanya untuk peserta yang hadir.",
    path: ["result"],
  });

export const trainingCertificateSchema = z
  .object({
    participantId: z.uuid(),
    path: z.string().min(3).max(300),
    mimeType: z.enum(["application/pdf", "image/webp", "image/jpeg"]),
    size: z.number().int().positive(),
    number: z.string().trim().max(80, "Nomor paling panjang 80 karakter."),
    issuedOn: z.string().regex(DATE).or(z.literal("")),
    expiresOn: z.string().regex(DATE).or(z.literal("")),
  })
  .refine((value) => !value.issuedOn || !value.expiresOn || value.expiresOn >= value.issuedOn, {
    message: "Tanggal berlaku tidak boleh sebelum tanggal terbit.",
    path: ["expiresOn"],
  });

export const closeTrainingSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(["selesai", "dibatalkan"]),
    note: z.string().trim().max(500, "Catatan paling panjang 500 karakter."),
  })
  .refine((value) => value.status === "selesai" || value.note.length >= 5, {
    message: "Tulis alasan pembatalan minimal 5 karakter.",
    path: ["note"],
  });

export const trainingIdSchema = z.object({ id: z.uuid() });
