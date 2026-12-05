import { z } from "zod";
import { PAYMENT_METHODS } from "@/config/sales";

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
