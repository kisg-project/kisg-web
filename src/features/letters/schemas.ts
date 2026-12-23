import { z } from "zod";
import { LETTER_SUBJECTS } from "@/config/letters";
import { unknownLetterPlaceholders } from "./utils";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const letterRequestSchema = z
  .object({
    typeId: z.uuid({ error: "Pilih jenis surat." }),
    userId: z.uuid().nullable(),
    purpose: z
      .string()
      .trim()
      .min(5, "Tulis keperluan surat minimal 5 karakter.")
      .max(300, "Keperluan paling panjang 300 karakter."),
    needsAssignment: z.boolean(),
    destination: z.string().trim().max(160, "Tempat tugas paling panjang 160 karakter."),
    taskStartsOn: z.string().regex(DATE).or(z.literal("")),
    taskEndsOn: z.string().regex(DATE).or(z.literal("")),
  })
  .superRefine((value, ctx) => {
    if (!value.needsAssignment) return;
    if (value.destination.length < 2)
      ctx.addIssue({
        code: "custom",
        message: "Isi tempat tugas minimal 2 karakter.",
        path: ["destination"],
      });
    if (!value.taskStartsOn)
      ctx.addIssue({
        code: "custom",
        message: "Pilih tanggal mulai tugas.",
        path: ["taskStartsOn"],
      });
    if (!value.taskEndsOn)
      ctx.addIssue({
        code: "custom",
        message: "Pilih tanggal selesai tugas.",
        path: ["taskEndsOn"],
      });
    if (value.taskStartsOn && value.taskEndsOn && value.taskEndsOn < value.taskStartsOn)
      ctx.addIssue({
        code: "custom",
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
        path: ["taskEndsOn"],
      });
  });
export type LetterRequestInput = z.infer<typeof letterRequestSchema>;

export const letterSubmitSchema = z.object({
  id: z.uuid(),
  body: z
    .string()
    .trim()
    .min(20, "Isi surat minimal 20 karakter.")
    .max(8000, "Isi surat paling panjang 8.000 karakter.")
    .refine((value) => !/\{[a-z_]+\}/.test(value), "Masih ada isian template yang belum terisi."),
});

export const letterRejectSchema = z.object({
  id: z.uuid(),
  note: z
    .string()
    .trim()
    .min(5, "Tulis alasan penolakan minimal 5 karakter.")
    .max(500, "Alasan paling panjang 500 karakter."),
});

export const letterIdSchema = z.object({ id: z.uuid() });

export const letterTypeSchema = z
  .object({
    id: z.uuid().nullable(),
    name: z
      .string()
      .trim()
      .min(3, "Isi nama surat minimal 3 karakter.")
      .max(80, "Nama surat paling panjang 80 karakter."),
    body: z
      .string()
      .trim()
      .min(20, "Isi template minimal 20 karakter.")
      .max(5000, "Template paling panjang 5.000 karakter.")
      .refine(
        (value) => unknownLetterPlaceholders(value).length === 0,
        "Ada isian yang tidak dikenal. Pakai isian dari daftar.",
      ),
    subject: z.enum(LETTER_SUBJECTS, { error: "Pilih untuk siapa surat ini." }),
    needsAssignment: z.boolean(),
    selfService: z.boolean(),
  })
  .refine((value) => !(value.selfService && value.subject === "keluar"), {
    message: "Surat untuk karyawan yang sudah keluar dibuat oleh HR.",
    path: ["selfService"],
  });
export type LetterTypeInput = z.infer<typeof letterTypeSchema>;
