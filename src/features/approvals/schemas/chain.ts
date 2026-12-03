import { z } from "zod";
import {
  APPROVAL_DOC_TYPES,
  APPROVAL_MAX_STEPS,
  APPROVAL_STEP_KINDS,
  AWAY_MAX_DAYS,
} from "@/config/approvals";

const hours = (label: string) =>
  z
    .number({ error: `Isi ${label} dalam jam.` })
    .int(`Isi ${label} dalam jam bulat.`)
    .min(1, `${label[0]?.toUpperCase() ?? ""}${label.slice(1)} minimal 1 jam.`)
    .max(168, `${label[0]?.toUpperCase() ?? ""}${label.slice(1)} maksimal 168 jam.`);

export const flowStepSchema = z
  .object({
    kind: z.enum(APPROVAL_STEP_KINDS, "Pilih jenis penyetuju."),
    positionId: z.uuid("Pilih jabatan.").nullable(),
    label: z.string().trim().max(80, "Nama langkah maksimal 80 karakter."),
    minAmount: z.number().int().min(0, "Nominal tidak boleh minus.").nullable(),
  })
  .refine((step) => step.kind !== "jabatan" || step.positionId !== null, {
    path: ["positionId"],
    message: "Pilih jabatan.",
  });

export const flowSchema = z
  .object({
    docType: z.enum(APPROVAL_DOC_TYPES),
    escalateHours: hours("batas waktu"),
    reminderHours: hours("pengingat"),
    steps: z
      .array(flowStepSchema)
      .min(1, "Alur butuh minimal satu langkah.")
      .max(APPROVAL_MAX_STEPS, `Alur maksimal ${String(APPROVAL_MAX_STEPS)} langkah.`),
  })
  .refine((flow) => flow.reminderHours <= flow.escalateHours, {
    path: ["reminderHours"],
    message: "Pengingat harus sebelum batas waktu.",
  });
export type FlowInput = z.input<typeof flowSchema>;

const dayMs = 86_400_000;

export const awaySchema = z
  .object({
    startsOn: z.iso.date("Pilih tanggal mulai."),
    endsOn: z.iso.date("Pilih tanggal selesai."),
    delegateId: z.union([z.uuid(), z.literal("tanpa")], "Pilih pengganti."),
  })
  .refine((away) => away.endsOn >= away.startsOn, {
    path: ["endsOn"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  })
  .refine((away) => (Date.parse(away.endsOn) - Date.parse(away.startsOn)) / dayMs < AWAY_MAX_DAYS, {
    path: ["endsOn"],
    message: `Maksimal ${String(AWAY_MAX_DAYS)} hari sekali isi.`,
  });
export type AwayInput = z.input<typeof awaySchema>;

export const removeAwaySchema = z.object({ id: z.uuid() });
