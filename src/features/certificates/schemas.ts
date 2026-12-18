import { z } from "zod";
import { CERTIFICATE_MAX_PER_POSITION } from "@/config/certificates";

const optionalText = (max: number, min: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .refine((value) => value === "" || value.length >= min, message);

export const certificateTypeSchema = z.object({
  id: z.uuid().nullable().optional(),
  name: z
    .string()
    .trim()
    .min(3, "Isi nama sertifikat minimal 3 karakter.")
    .max(80, "Nama sertifikat paling panjang 80 karakter."),
  issuer: optionalText(80, 2, "Isi penerbit 2 sampai 80 karakter, atau kosongkan."),
  validMonths: z
    .number({ error: "Isi masa berlaku dengan angka bulan." })
    .int("Isi masa berlaku dengan angka bulan.")
    .min(1, "Masa berlaku antara 1 dan 120 bulan.")
    .max(120, "Masa berlaku antara 1 dan 120 bulan.")
    .nullable(),
  description: optionalText(300, 1, "Keterangan paling panjang 300 karakter."),
});
export type CertificateTypeInput = z.infer<typeof certificateTypeSchema>;

export const certificateTypeIdSchema = z.object({ id: z.uuid() });

export const positionCertificatesSchema = z.object({
  positionId: z.uuid(),
  typeIds: z
    .array(z.uuid())
    .max(
      CERTIFICATE_MAX_PER_POSITION,
      `Paling banyak ${String(CERTIFICATE_MAX_PER_POSITION)} sertifikat wajib per jabatan.`,
    ),
});
