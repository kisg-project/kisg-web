import { z } from "zod";
import {
  LEAD_LOST_REASONS,
  LEAD_STAGES,
  LEAD_TEMPERATURES,
  LOGGABLE_ACTIVITIES,
  MANUAL_LEAD_SOURCES,
  MAX_DAILY_LEAD_QUOTA,
  MAX_LEAD_TAGS,
  MAX_TAG_LENGTH,
} from "@/config/crm";
import { normalizePhoneID } from "@/lib/format";
import { parseTags } from "./utils";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || undefined);

export const createLeadSchema = z.object({
  fullName: z.string().trim().min(2, "Isi nama konsumen.").max(120, "Nama maksimal 120 karakter."),
  phone: z
    .string()
    .trim()
    .refine((value) => normalizePhoneID(value) !== null, "Isi nomor HP yang valid, misal 0812..."),
  email: z
    .union([z.literal(""), z.email("Format email belum benar.")])
    .optional()
    .transform((value) => value || undefined),
  projectId: z.uuid().nullable().optional(),
  source: z.enum(MANUAL_LEAD_SOURCES, "Pilih sumber lead."),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
  consent: z.literal(true, "Konsumen harus setuju datanya disimpan."),
});
export type CreateLeadInput = z.input<typeof createLeadSchema>;

export const changeStageSchema = z
  .object({
    leadId: z.uuid(),
    stage: z.enum(LEAD_STAGES, "Pilih tahap."),
    lostReasonCode: z.enum(LEAD_LOST_REASONS).nullable().optional(),
    lostReason: optionalText(300, "Keterangan maksimal 300 karakter."),
  })
  .superRefine((value, ctx) => {
    if (value.stage !== "batal") return;
    if (!value.lostReasonCode) {
      ctx.addIssue({ code: "custom", path: ["lostReasonCode"], message: "Pilih alasan batal." });
    } else if (value.lostReasonCode === "lainnya" && (value.lostReason?.length ?? 0) < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "Tulis alasan batal minimal 5 karakter.",
      });
    }
  });
export type ChangeStageInput = z.input<typeof changeStageSchema>;

export const logActivitySchema = z.object({
  leadId: z.uuid(),
  clientId: z.uuid(),
  type: z.enum(LOGGABLE_ACTIVITIES, "Pilih jenis aktivitas."),
  body: z
    .string()
    .trim()
    .min(3, "Tulis hasilnya minimal 3 karakter.")
    .max(1000, "Catatan maksimal 1000 karakter."),
});
export type LogActivityInput = z.input<typeof logActivitySchema>;

export const reassignLeadSchema = z.object({
  leadId: z.uuid(),
  toUserId: z.union([z.uuid(), z.literal("antrean")], "Pilih marketing."),
});
export type ReassignLeadInput = z.input<typeof reassignLeadSchema>;

export const crmSettingsSchema = z.object({
  slaMinutes: z
    .number("Isi angka menit.")
    .int("Isi angka bulat.")
    .min(5, "Minimal 5 menit.")
    .max(1440, "Maksimal 1440 menit (24 jam)."),
});
export type CrmSettingsInput = z.input<typeof crmSettingsSchema>;

export const distributionSchema = z.object({
  userId: z.uuid(),
  acceptsLeads: z.boolean(),
  weight: z.number("Pilih bobot.").int().min(1, "Bobot 1 sampai 5.").max(5, "Bobot 1 sampai 5."),
  dailyQuota: z
    .number("Isi angka kuota.")
    .int("Isi angka bulat.")
    .min(1, "Kuota minimal 1 lead.")
    .max(MAX_DAILY_LEAD_QUOTA, `Kuota maksimal ${String(MAX_DAILY_LEAD_QUOTA)} lead.`)
    .nullable(),
});
export type DistributionInput = z.input<typeof distributionSchema>;

export const availabilitySchema = z.object({ acceptsLeads: z.boolean() });

export const leadLabelsSchema = z.object({
  leadId: z.uuid(),
  temperature: z.enum(LEAD_TEMPERATURES).nullable(),
  tags: z
    .string()
    .max(400, "Tag terlalu panjang.")
    .superRefine((value, ctx) => {
      const tags = parseTags(value);
      if (tags.length > MAX_LEAD_TAGS)
        ctx.addIssue({ code: "custom", message: `Tag paling banyak ${String(MAX_LEAD_TAGS)}.` });
      else if (tags.some((tag) => tag.length < 2))
        ctx.addIssue({ code: "custom", message: "Setiap tag minimal 2 karakter." });
      else if (tags.some((tag) => tag.length > MAX_TAG_LENGTH))
        ctx.addIssue({
          code: "custom",
          message: `Setiap tag maksimal ${String(MAX_TAG_LENGTH)} karakter.`,
        });
    })
    .transform(parseTags),
});
export type LeadLabelsInput = z.input<typeof leadLabelsSchema>;
export type LeadLabelsOutput = z.output<typeof leadLabelsSchema>;

export const waTemplateSchema = z.object({
  id: z.uuid().optional(),
  stage: z.union([z.enum(LEAD_STAGES), z.literal("semua")], "Pilih tahap."),
  title: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter.")
    .max(60, "Judul maksimal 60 karakter."),
  body: z
    .string()
    .trim()
    .min(10, "Isi pesan minimal 10 karakter.")
    .max(1000, "Isi pesan maksimal 1000 karakter."),
});
export type WaTemplateInput = z.input<typeof waTemplateSchema>;

export const removeWaTemplateSchema = z.object({ id: z.uuid() });

export const logWhatsappSchema = z.object({
  leadId: z.uuid(),
  clientId: z.uuid(),
  templateId: z.uuid().nullable(),
});
export type LogWhatsappInput = z.input<typeof logWhatsappSchema>;
