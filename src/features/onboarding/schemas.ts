import { z } from "zod";
import {
  CHECKLIST_KINDS,
  CHECKLIST_PARTIES,
  EXIT_REASONS,
  OFFBOARDING_REASONS,
} from "@/config/onboarding";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || null);

export const templateSchema = z.object({
  id: z.uuid().nullable().optional(),
  kind: z.enum(CHECKLIST_KINDS),
  title: z
    .string()
    .trim()
    .min(3, "Isi nama tugas minimal 3 karakter.")
    .max(120, "Nama tugas maksimal 120 karakter."),
  description: optionalText(500, "Keterangan maksimal 500 karakter."),
  party: z.enum(CHECKLIST_PARTIES, "Pilih pihak yang mengerjakan."),
  dueDays: z
    .number("Isi tenggat dalam hari.")
    .int("Isi tenggat tanpa desimal.")
    .min(-90, "Tenggat paling cepat 90 hari sebelumnya.")
    .max(90, "Tenggat paling lambat 90 hari setelahnya."),
});
export type TemplateInput = z.input<typeof templateSchema>;

export const templateIdSchema = z.object({ id: z.uuid() });

export const startOffboardingSchema = z.object({
  userId: z.uuid("Pilih karyawan."),
  reason: z.enum(OFFBOARDING_REASONS, "Pilih alasan berhenti."),
  lastDay: z.string().regex(DATE, "Isi hari kerja terakhir."),
  note: optionalText(1000, "Catatan maksimal 1.000 karakter."),
});

export const checklistTaskSchema = z.object({
  taskId: z.uuid(),
  done: z.boolean(),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
});

export const exitInterviewSchema = z.object({
  checklistId: z.uuid(),
  reason: z.enum(EXIT_REASONS, "Pilih alasan utama berhenti."),
  rating: z
    .number("Pilih nilai 1 sampai 5.")
    .int()
    .min(1, "Pilih nilai 1 sampai 5.")
    .max(5, "Pilih nilai 1 sampai 5."),
  wouldReturn: z.boolean("Pilih bersedia atau tidak."),
  liked: optionalText(1000, "Maksimal 1.000 karakter."),
  improve: optionalText(1000, "Maksimal 1.000 karakter."),
  notes: optionalText(1000, "Maksimal 1.000 karakter."),
});

export const cancelChecklistSchema = z.object({
  checklistId: z.uuid(),
  note: z
    .string()
    .trim()
    .min(3, "Tulis alasan pembatalan.")
    .max(500, "Alasan maksimal 500 karakter."),
});
