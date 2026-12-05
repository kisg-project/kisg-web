import { z } from "zod";
import { CUSTOMER_DOCUMENT_KINDS, PAYMENT_METHODS } from "@/config/sales";

export const bookUnitSchema = z.object({
  unitId: z.uuid(),
  leadId: z.uuid("Pilih lead pembeli."),
  method: z.enum(PAYMENT_METHODS, "Pilih cara bayar."),
  note: z
    .string()
    .trim()
    .max(500, "Catatan maksimal 500 karakter.")
    .nullish()
    .transform((value) => value || null),
});
export type BookUnitInput = z.input<typeof bookUnitSchema>;
export type BookUnitValues = z.output<typeof bookUnitSchema>;

export const bookingProofSchema = z.object({
  dealId: z.uuid(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  path: z.string().min(1, "Unggah bukti transfer dulu."),
});

export const verifyBookingSchema = z
  .object({
    dealId: z.uuid(),
    accept: z.boolean(),
    reason: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.accept || (value.reason?.length ?? 0) >= 5, {
    path: ["reason"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });
export type VerifyBookingInput = z.input<typeof verifyBookingSchema>;

export const cancelBookingSchema = z.object({
  dealId: z.uuid(),
  reason: z
    .string({ error: "Tulis alasan pembatalan." })
    .trim()
    .min(5, "Tulis alasan pembatalan, minimal 5 huruf.")
    .max(300, "Alasan maksimal 300 karakter."),
});
export type CancelBookingInput = z.input<typeof cancelBookingSchema>;

export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => value || null);

export const sprRequestSchema = z.object({
  dealId: z.uuid(),
  fullName: z
    .string({ error: "Isi nama sesuai KTP." })
    .trim()
    .min(2, "Isi nama sesuai KTP.")
    .max(120, "Nama maksimal 120 karakter."),
  nik: z
    .string({ error: "Isi NIK." })
    .trim()
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => /^\d{16}$/.test(value), "NIK harus 16 angka."),
  address: z
    .string({ error: "Isi alamat sesuai KTP." })
    .trim()
    .min(5, "Isi alamat sesuai KTP.")
    .max(300, "Alamat maksimal 300 karakter."),
  birthPlace: optional(80, "Tempat lahir maksimal 80 karakter."),
  birthDate: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null)
    .refine(
      (value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value),
      "Tanggal lahir tidak valid.",
    ),
  occupation: optional(80, "Pekerjaan maksimal 80 karakter."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .nullish()
    .transform((value) => value || null)
    .refine(
      (value) => value === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value),
      "Format email tidak valid.",
    ),
});
export type SprRequestInput = z.input<typeof sprRequestSchema>;
export type SprRequestValues = z.output<typeof sprRequestSchema>;

export const sprSignedSchema = z.object({
  dealId: z.uuid(),
  path: z.string().min(1, "Unggah PDF SPR bertanda tangan dulu."),
  meteraiSerial: z
    .string({ error: "Isi nomor seri e-Meterai." })
    .trim()
    .min(5, "Isi nomor seri e-Meterai.")
    .max(60, "Nomor seri maksimal 60 karakter."),
});

export const sprTermsSchema = z.object({
  terms: z
    .string({ error: "Isi syarat SPR." })
    .trim()
    .min(20, "Syarat SPR minimal 20 karakter.")
    .max(6000, "Syarat SPR maksimal 6.000 karakter."),
});
export type SprTermsInput = z.input<typeof sprTermsSchema>;

export const SPR_STATUS_META = {
  draf: { label: "SPR belum dibuat", tone: "bg-neutral-100 text-neutral-700" },
  menunggu_persetujuan: {
    label: "SPR menunggu persetujuan",
    tone: "bg-warning-100 text-warning-800",
  },
  ditolak: { label: "SPR ditolak", tone: "bg-danger-100 text-danger-700" },
  disetujui: { label: "SPR disetujui", tone: "bg-info-100 text-info-800" },
  ditandatangani: { label: "SPR bermeterai", tone: "bg-success-100 text-success-800" },
} as const;
export type SprStatus = keyof typeof SPR_STATUS_META;

export const scheduleSchema = z.object({
  dealId: z.uuid(),
  downPayment: z.coerce
    .number({ error: "Isi uang muka." })
    .int("Uang muka tanpa koma.")
    .min(0, "Uang muka tidak boleh minus."),
  months: z.coerce
    .number({ error: "Isi jumlah bulan." })
    .int("Jumlah bulan tanpa koma.")
    .min(1, "Minimal 1 bulan.")
    .max(120, "Maksimal 120 bulan."),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal jatuh tempo pertama."),
});
export type ScheduleInput = z.input<typeof scheduleSchema>;
export type ScheduleValues = z.output<typeof scheduleSchema>;

export const customerPaymentSchema = z.object({
  scheduleId: z.uuid(),
  amount: z.coerce.number().int().positive("Isi nominal pembayaran."),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  path: z.string().min(1, "Unggah bukti transfer dulu."),
});

export const verifyPaymentSchema = z
  .object({
    paymentId: z.uuid(),
    accept: z.boolean(),
    reason: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.accept || (value.reason?.length ?? 0) >= 5, {
    path: ["reason"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });

export const paymentRulesSchema = z.object({
  dpMinPercent: z.coerce
    .number({ error: "Isi DP minimal." })
    .min(0, "Minimal 0%.")
    .max(100, "Maksimal 100%."),
  cashKerasDays: z.coerce
    .number({ error: "Isi batas pelunasan." })
    .int()
    .min(1, "Minimal 1 hari.")
    .max(365, "Maksimal 365 hari."),
  maxCashBertahapMonths: z.coerce
    .number({ error: "Isi tenor cash bertahap." })
    .int()
    .min(1, "Minimal 1 bulan.")
    .max(60, "Maksimal 60 bulan."),
  maxInhouseMonths: z.coerce
    .number({ error: "Isi tenor inhouse." })
    .int()
    .min(1, "Minimal 1 bulan.")
    .max(120, "Maksimal 120 bulan."),
});
export type PaymentRulesInput = z.input<typeof paymentRulesSchema>;

export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;

export const customerDocumentSchema = z
  .object({
    leadId: z.uuid(),
    kind: z.enum(CUSTOMER_DOCUMENT_KINDS, "Pilih jenis berkas."),
    path: z.string().min(1).max(300),
    mimeType: z.enum(DOCUMENT_TYPES),
    size: z.number().int().min(1).max(DOCUMENT_MAX_BYTES, "Ukuran berkas maksimal 5 MB."),
    note: z
      .string()
      .trim()
      .max(200, "Keterangan maksimal 200 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.kind !== "lainnya" || Boolean(value.note), {
    path: ["note"],
    message: "Tulis nama berkas untuk jenis lainnya.",
  });
export type CustomerDocumentInput = z.input<typeof customerDocumentSchema>;

export const reviewDocumentSchema = z
  .object({
    documentId: z.uuid(),
    valid: z.boolean(),
    note: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.valid || (value.note?.length ?? 0) >= 5, {
    path: ["note"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });

export const removeDocumentSchema = z.object({ documentId: z.uuid() });
