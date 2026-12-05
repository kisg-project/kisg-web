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
