import { z } from "zod";
import { CONTRACT_MAX_CLAUSES, CONTRACT_PDF_MAX_BYTES } from "@/config/contracts";
import { EMPLOYMENT_NEEDS_END, EMPLOYMENT_STATUSES } from "@/config/hr";
import { refineSignature, signatureFields } from "@/features/approvals/schemas";
import { contractTooLong } from "./utils";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || null);
const rupiah = (label: string) =>
  z
    .number(`Isi ${label}.`)
    .int(`${label} tanpa desimal.`)
    .min(0, `${label} tidak boleh minus.`)
    .max(10_000_000_000, `${label} maksimal Rp10 miliar.`);

export const contractSchema = z
  .object({
    id: z.uuid().nullable().optional(),
    userId: z.uuid("Pilih karyawan."),
    status: z.enum(EMPLOYMENT_STATUSES, "Pilih status kerja."),
    positionName: z
      .string()
      .trim()
      .min(2, "Isi jabatan minimal 2 karakter.")
      .max(80, "Jabatan maksimal 80 karakter."),
    workLocation: optionalText(120, "Lokasi kerja maksimal 120 karakter."),
    startsOn: z.string().regex(DATE, "Isi tanggal mulai."),
    endsOn: z
      .string()
      .regex(DATE, "Tanggal berakhir tidak valid.")
      .nullable()
      .optional()
      .transform((value) => value ?? null),
    baseSalary: rupiah("Gaji"),
    allowance: rupiah("Tunjangan").default(0),
    extraTerms: optionalText(2000, "Ketentuan tambahan maksimal 2.000 karakter."),
    note: optionalText(500, "Catatan maksimal 500 karakter."),
  })
  .superRefine((value, context) => {
    if (value.status === "tetap") return;
    const needsEnd = EMPLOYMENT_NEEDS_END.includes(value.status);
    if (needsEnd && !value.endsOn) {
      context.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Isi tanggal berakhir untuk status ini.",
      });
      return;
    }
    if (value.endsOn && value.endsOn < value.startsOn) {
      context.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
      });
      return;
    }
    const tooLong = value.endsOn
      ? contractTooLong(value.status, value.startsOn, value.endsOn)
      : null;
    if (tooLong) context.addIssue({ code: "custom", path: ["endsOn"], message: tooLong });
  });
export type ContractInput = z.input<typeof contractSchema>;

export const clauseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Isi judul pasal minimal 2 karakter.")
    .max(80, "Judul pasal maksimal 80 karakter."),
  body: z
    .string()
    .trim()
    .min(10, "Isi pasal minimal 10 karakter.")
    .max(2000, "Isi pasal maksimal 2.000 karakter."),
});

export const contractTemplateSchema = z.object({
  status: z.enum(EMPLOYMENT_STATUSES),
  title: z
    .string()
    .trim()
    .min(5, "Isi judul minimal 5 karakter.")
    .max(120, "Judul maksimal 120 karakter."),
  clauses: z
    .array(clauseSchema)
    .min(1, "Isi minimal satu pasal.")
    .max(CONTRACT_MAX_CLAUSES, `Pasal maksimal ${String(CONTRACT_MAX_CLAUSES)}.`),
});
export type ContractTemplateInput = z.input<typeof contractTemplateSchema>;

export const contractIdSchema = z.object({ id: z.uuid() });

const reason = (message: string) =>
  z.string(message).trim().min(5, message).max(500, "Maksimal 500 karakter.");

export const cancelContractSchema = z.object({
  id: z.uuid(),
  note: reason("Tulis alasan pembatalan minimal 5 karakter."),
});

export const declineContractSchema = z.object({
  id: z.uuid(),
  note: reason("Tulis bagian yang perlu diperbaiki, minimal 5 karakter."),
});

export const sealContractSchema = z.object({
  id: z.uuid(),
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/, "Unggah ulang PDF kontrak."),
  size: z.number().int().min(1).max(CONTRACT_PDF_MAX_BYTES, "Ukuran PDF maksimal 5 MB."),
  meteraiSerial: z
    .string("Isi nomor seri meterai.")
    .trim()
    .min(5, "Isi nomor seri meterai.")
    .max(60, "Nomor seri meterai maksimal 60 karakter."),
});

export const signContractSchema = z
  .object({ ...signatureFields, id: z.uuid() })
  .superRefine(refineSignature);
