import { z } from "zod";
import { CHANGE_KINDS } from "@/config/employment-changes";
import { toJakartaDateString } from "@/lib/format";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const rupiah = (label: string) =>
  z
    .number(`Isi ${label}.`)
    .int(`${label} tanpa desimal.`)
    .min(0, `${label} tidak boleh minus.`)
    .max(10_000_000_000, `${label} maksimal Rp10 miliar.`);

export const changeSchema = z
  .object({
    id: z.uuid().nullable().optional(),
    userId: z.uuid("Pilih karyawan."),
    kind: z.enum(CHANGE_KINDS, "Pilih jenis perubahan."),
    effectiveOn: z.string().regex(DATE, "Isi tanggal berlaku."),
    changePosition: z.boolean(),
    toPositionId: z.uuid("Pilih jabatan baru.").nullable(),
    changeLocation: z.boolean(),
    toLocationId: z.uuid().nullable(),
    changeManager: z.boolean(),
    toManagerId: z.uuid().nullable(),
    changeSalary: z.boolean(),
    toBaseSalary: rupiah("Gaji pokok").nullable(),
    toAllowance: rupiah("Tunjangan").nullable(),
    reason: z
      .string()
      .trim()
      .min(5, "Tulis alasan minimal 5 karakter.")
      .max(500, "Alasan maksimal 500 karakter."),
    note: z
      .string()
      .trim()
      .max(500, "Catatan maksimal 500 karakter.")
      .optional()
      .transform((value) => value || null),
  })
  .superRefine((value, context) => {
    const issue = (path: string, message: string) => {
      context.addIssue({ code: "custom", path: [path], message });
    };
    if (value.effectiveOn < toJakartaDateString(new Date())) {
      issue("effectiveOn", "Tanggal berlaku paling cepat hari ini.");
    }
    if (value.kind === "penyesuaian_gaji" && (!value.changeSalary || value.changePosition)) {
      issue("kind", "Penyesuaian gaji hanya mengubah gaji.");
    }
    if (
      value.kind === "mutasi" &&
      !value.changePosition &&
      !value.changeLocation &&
      !value.changeManager
    ) {
      issue("kind", "Pilih jabatan, lokasi, atau atasan baru.");
    }
    if (
      (value.kind === "promosi" || value.kind === "demosi" || value.changePosition) &&
      !value.toPositionId
    ) {
      issue("toPositionId", "Pilih jabatan baru.");
    }
    if (value.changeManager && value.toManagerId === value.userId) {
      issue("toManagerId", "Atasan tidak boleh karyawan itu sendiri.");
    }
    if (value.changeSalary && value.toBaseSalary === null)
      issue("toBaseSalary", "Isi gaji pokok baru.");
    if (value.changeSalary && value.toAllowance === null)
      issue("toAllowance", "Isi tunjangan baru.");
  });
export type ChangeInput = z.input<typeof changeSchema>;

export const changeIdSchema = z.object({ id: z.uuid() });

export const cancelChangeSchema = z.object({
  id: z.uuid(),
  note: z
    .string("Tulis alasan pembatalan minimal 5 karakter.")
    .trim()
    .min(5, "Tulis alasan pembatalan minimal 5 karakter.")
    .max(500, "Maksimal 500 karakter."),
});
