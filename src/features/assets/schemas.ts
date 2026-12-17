import { z } from "zod";
import { ASSET_CATEGORIES, ASSET_CONDITIONS, ASSET_DISPOSALS } from "@/config/assets";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || null);
const rupiah = (message: string) =>
  z
    .number(message)
    .int("Isi tanpa desimal.")
    .min(0, message)
    .max(100_000_000_000, "Nilai terlalu besar.");

export const assetSchema = z
  .object({
    id: z.uuid().nullable().optional(),
    name: z.string().trim().min(2, "Isi nama aset.").max(120, "Nama aset maksimal 120 karakter."),
    category: z.enum(ASSET_CATEGORIES, "Pilih kategori."),
    brand: optionalText(60, "Merek maksimal 60 karakter."),
    model: optionalText(80, "Model maksimal 80 karakter."),
    serialNumber: optionalText(80, "Nomor seri maksimal 80 karakter."),
    plateNumber: optionalText(15, "Nomor polisi maksimal 15 karakter."),
    purchaseDate: z.string().regex(DATE, "Isi tanggal beli."),
    purchasePrice: rupiah("Isi harga beli."),
    usefulLifeMonths: z
      .number("Isi umur ekonomis.")
      .int("Isi dalam bulan.")
      .min(1, "Umur ekonomis minimal 1 bulan.")
      .max(600, "Umur ekonomis maksimal 600 bulan."),
    residualValue: rupiah("Isi nilai sisa, 0 kalau tidak ada."),
    location: optionalText(120, "Lokasi maksimal 120 karakter."),
    condition: z.enum(ASSET_CONDITIONS, "Pilih kondisi."),
    notes: optionalText(1000, "Catatan maksimal 1.000 karakter."),
    photoPath: z.string().max(300).nullable().optional(),
  })
  .superRefine((value, context) => {
    if (value.residualValue > value.purchasePrice) {
      context.addIssue({
        code: "custom",
        path: ["residualValue"],
        message: "Nilai sisa tidak boleh melebihi harga beli.",
      });
    }
    if (value.category === "kendaraan" && !value.plateNumber) {
      context.addIssue({
        code: "custom",
        path: ["plateNumber"],
        message: "Isi nomor polisi kendaraan.",
      });
    }
  });
export type AssetInput = z.input<typeof assetSchema>;

export const assignAssetSchema = z.object({
  assetId: z.uuid(),
  userId: z.uuid("Pilih karyawan penerima."),
  condition: z.enum(["baik", "perlu_perbaikan"], "Pilih kondisi saat diserahkan."),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
});

export const returnAssetSchema = z.object({
  assignmentId: z.uuid(),
  condition: z.enum(ASSET_CONDITIONS, "Pilih kondisi saat diterima."),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
});

export const acknowledgeAssetSchema = z.object({ assignmentId: z.uuid() });
export const assetIdSchema = z.object({ assetId: z.uuid() });

export const repairAssetSchema = z.object({
  assetId: z.uuid(),
  inRepair: z.boolean(),
  note: optionalText(1000, "Catatan maksimal 1.000 karakter."),
});

export const disposeAssetSchema = z
  .object({
    assetId: z.uuid(),
    kind: z.enum(ASSET_DISPOSALS, "Pilih cara pelepasan."),
    disposedOn: z.string().regex(DATE, "Isi tanggal pelepasan."),
    value: z.number().int().min(0).nullable(),
    note: z
      .string()
      .trim()
      .min(3, "Tulis alasan pelepasan aset.")
      .max(500, "Alasan maksimal 500 karakter."),
  })
  .superRefine((value, context) => {
    if (value.kind === "dijual" && !value.value) {
      context.addIssue({ code: "custom", path: ["value"], message: "Isi nilai jual aset." });
    }
  });
