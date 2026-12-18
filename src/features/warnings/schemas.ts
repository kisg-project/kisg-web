import { z } from "zod";
import { signatureFields, refineSignature } from "@/features/approvals/schemas";
import {
  WARNING_EVIDENCE_MAX_BYTES,
  WARNING_EVIDENCE_TYPES,
  WARNING_LEVELS,
  WARNING_MAX_EVIDENCE,
} from "@/config/warnings";
import { toJakartaDateString } from "@/lib/format";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 24 * 60 * 60 * 1000;

export const evidenceSchema = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|webp)$/i, "Unggah bukti lagi."),
  mime: z.enum(WARNING_EVIDENCE_TYPES, "Bukti harus foto atau PDF."),
  size: z.number().int().min(1).max(WARNING_EVIDENCE_MAX_BYTES, "Ukuran bukti maksimal 5 MB."),
});

export const warningSchema = z
  .object({
    id: z.uuid().nullable().optional(),
    userId: z.uuid("Pilih karyawan."),
    level: z.enum(WARNING_LEVELS, "Pilih tingkat surat peringatan."),
    violation: z
      .string()
      .trim()
      .min(5, "Tulis pelanggaran minimal 5 karakter.")
      .max(300, "Pelanggaran maksimal 300 karakter."),
    chronology: z
      .string()
      .trim()
      .min(10, "Tulis kronologi minimal 10 karakter.")
      .max(3000, "Kronologi maksimal 3000 karakter."),
    incidentOn: z.string().regex(DATE, "Isi tanggal kejadian."),
    evidence: z.array(evidenceSchema).max(WARNING_MAX_EVIDENCE),
    keep: z.array(z.uuid()).max(WARNING_MAX_EVIDENCE),
  })
  .superRefine((value, context) => {
    const today = toJakartaDateString(new Date());
    const earliest = toJakartaDateString(new Date(Date.now() - 365 * DAY));
    if (value.incidentOn > today || value.incidentOn < earliest) {
      context.addIssue({
        code: "custom",
        path: ["incidentOn"],
        message: "Tanggal kejadian paling lama setahun lalu dan tidak boleh di masa depan.",
      });
    }
    if (value.evidence.length + value.keep.length > WARNING_MAX_EVIDENCE) {
      context.addIssue({
        code: "custom",
        path: ["evidence"],
        message: `Bukti paling banyak ${String(WARNING_MAX_EVIDENCE)} berkas.`,
      });
    }
  });
export type WarningInput = z.input<typeof warningSchema>;

export const warningIdSchema = z.object({ id: z.uuid() });

const reason = (message: string) =>
  z.string(message).trim().min(5, message).max(500, "Maksimal 500 karakter.");

export const cancelWarningSchema = z.object({
  id: z.uuid(),
  note: reason("Tulis alasan pembatalan minimal 5 karakter."),
});

export const revokeWarningSchema = z.object({
  id: z.uuid(),
  note: reason("Tulis alasan pencabutan minimal 5 karakter."),
});

export const refuseWarningSchema = z.object({
  id: z.uuid(),
  note: reason("Tulis kejadian dan saksinya minimal 5 karakter."),
});

export const signWarningSchema = z
  .object({
    ...signatureFields,
    id: z.uuid(),
    reply: z
      .string()
      .trim()
      .max(1000, "Tanggapan maksimal 1000 karakter.")
      .optional()
      .transform((value) => value || undefined),
  })
  .superRefine(refineSignature);
