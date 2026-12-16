import { z } from "zod";
import { UNIT_POSITIONS } from "@/config/units";
import { formatRupiah, toJakartaDateString } from "@/lib/format";
import { siteplanPointsSchema } from "@/lib/siteplan";

const area = (label: string) =>
  z.coerce
    .number({ error: `Isi ${label}.` })
    .positive(`${label[0]?.toUpperCase() ?? ""}${label.slice(1)} harus lebih dari 0.`)
    .max(10_000, `${label[0]?.toUpperCase() ?? ""}${label.slice(1)} terlalu besar.`);

export const unitSchema = z.object({
  id: z.uuid().optional(),
  projectId: z.uuid("Pilih proyek."),
  unitTypeId: z.uuid().nullable(),
  cluster: z
    .string()
    .trim()
    .max(60, "Cluster maksimal 60 karakter.")
    .optional()
    .transform((value) => value || undefined),
  block: z.string().trim().min(1, "Isi blok.").max(20, "Blok maksimal 20 karakter."),
  number: z.string().trim().min(1, "Isi nomor kavling.").max(20, "Nomor maksimal 20 karakter."),
  landArea: area("luas tanah"),
  buildingArea: area("luas bangunan"),
  excessLandArea: z.coerce.number().min(0, "Kelebihan tanah tidak boleh minus.").max(10_000),
  position: z.enum(UNIT_POSITIONS, "Pilih posisi."),
  facing: z
    .string()
    .trim()
    .max(30, "Hadap maksimal 30 karakter.")
    .optional()
    .transform((value) => value || undefined),
  price: z.coerce
    .number({ error: "Isi harga." })
    .int("Harga tanpa koma.")
    .min(1_000_000, "Harga minimal Rp1.000.000.")
    .max(100_000_000_000, "Harga terlalu besar."),
});
export type UnitInput = z.input<typeof unitSchema>;

export const holdUnitSchema = z.object({
  unitId: z.uuid(),
  leadId: z.uuid().nullable().optional(),
  note: z
    .string()
    .trim()
    .max(300, "Catatan maksimal 300 karakter.")
    .optional()
    .transform((value) => value || undefined),
});
export type HoldUnitInput = z.input<typeof holdUnitSchema>;

export const releaseHoldSchema = z.object({ unitId: z.uuid() });

export const unitSiteplanSchema = z.object({
  unitId: z.uuid("Pilih unit."),
  points: siteplanPointsSchema.nullable(),
});
export type UnitSiteplanInput = z.input<typeof unitSiteplanSchema>;

export const unitSettingsSchema = z.object({
  holdHours: z.coerce
    .number({ error: "Isi lama hold." })
    .int("Lama hold dalam jam bulat.")
    .min(1, "Lama hold minimal 1 jam.")
    .max(168, "Lama hold maksimal 168 jam (7 hari)."),
  maxHoldsPerPerson: z.coerce
    .number({ error: "Isi batas hold." })
    .int()
    .min(1, "Batas hold minimal 1 unit.")
    .max(20, "Batas hold maksimal 20 unit."),
  bookingFee: z.coerce
    .number({ error: "Isi booking fee." })
    .int("Booking fee tanpa koma.")
    .min(0, "Booking fee tidak boleh minus.")
    .max(1_000_000_000, "Booking fee terlalu besar."),
  bookingProofHours: z.coerce
    .number({ error: "Isi batas kirim bukti." })
    .int("Batas kirim bukti dalam jam bulat.")
    .min(1, "Batas kirim bukti minimal 1 jam.")
    .max(168, "Batas kirim bukti maksimal 168 jam (7 hari)."),
});
export type UnitSettingsInput = z.input<typeof unitSettingsSchema>;

const count = (label: string, max: number) =>
  z.coerce
    .number({ error: `Isi ${label}.` })
    .int(`Jumlah ${label} tanpa koma.`)
    .min(0, `Jumlah ${label} tidak boleh minus.`)
    .max(max, `Jumlah ${label} terlalu besar.`);

const lines = (label: string) =>
  z
    .string()
    .max(2000, `${label} terlalu panjang.`)
    .optional()
    .transform((value) =>
      (value ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(z.string().max(120, `Setiap baris ${label.toLowerCase()} maksimal 120 karakter.`))
        .max(20, `${label} maksimal 20 baris.`),
    );

export const unitTypeSchema = z.object({
  id: z.uuid().optional(),
  projectId: z.uuid("Pilih proyek."),
  name: z.string().trim().min(2, "Isi nama tipe.").max(60, "Nama tipe maksimal 60 karakter."),
  landArea: area("luas tanah"),
  buildingArea: area("luas bangunan"),
  bedrooms: count("kamar tidur", 20),
  bathrooms: count("kamar mandi", 20),
  floors: z.coerce
    .number({ error: "Isi jumlah lantai." })
    .int("Jumlah lantai tanpa koma.")
    .min(1, "Jumlah lantai minimal 1.")
    .max(5, "Jumlah lantai maksimal 5."),
  priceFrom: z
    .union([z.literal(""), z.coerce.number({ error: "Isi harga dengan angka." })])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value))
    .pipe(
      z
        .number()
        .int("Harga tanpa koma.")
        .min(1_000_000, "Harga minimal Rp1.000.000.")
        .max(100_000_000_000, "Harga terlalu besar.")
        .nullable(),
    ),
  showPrice: z.boolean(),
  features: lines("Fasilitas"),
  priceIncludes: lines("Harga sudah termasuk"),
  priceExcludes: lines("Belum termasuk"),
  materials: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Isi bagian.").max(40, "Bagian maksimal 40 karakter."),
        value: z
          .string()
          .trim()
          .min(1, "Isi material.")
          .max(120, "Material maksimal 120 karakter."),
      }),
    )
    .max(30, "Spesifikasi maksimal 30 baris."),
});
export type UnitTypeInput = z.input<typeof unitTypeSchema>;

export const removeUnitTypeSchema = z.object({ id: z.uuid() });

const rupiah = (label: string, min: number, max: number) => {
  const title = `${label[0]?.toUpperCase() ?? ""}${label.slice(1)}`;
  return z
    .number({ error: `Isi ${label}.` })
    .int(`${title} tanpa koma.`)
    .min(min, min === 0 ? `${title} tidak boleh minus.` : `${title} minimal ${formatRupiah(min)}.`)
    .max(max, `${title} terlalu besar.`);
};

export const priceListSchema = z
  .object({
    id: z.uuid().optional(),
    projectId: z.uuid("Pilih proyek."),
    name: z
      .string()
      .trim()
      .min(3, "Nama daftar harga minimal 3 huruf.")
      .max(80, "Nama daftar harga maksimal 80 karakter."),
    effectiveOn: z.iso.date("Pilih tanggal mulai berlaku."),
    hookSurcharge: rupiah("tambahan hook", 0, 10_000_000_000),
    gardenSurcharge: rupiah("tambahan depan taman", 0, 10_000_000_000),
    excessLandPrice: rupiah("harga kelebihan tanah", 0, 1_000_000_000),
    note: z
      .string()
      .trim()
      .max(500, "Catatan maksimal 500 karakter.")
      .optional()
      .transform((value) => value || undefined),
    items: z.array(
      z.object({
        unitTypeId: z.uuid(),
        typeName: z.string(),
        basePrice: rupiah("harga dasar", 1_000_000, 100_000_000_000).nullable(),
      }),
    ),
    overrides: z
      .array(
        z.object({
          unitId: z.uuid("Pilih unit."),
          price: rupiah("harga khusus", 1_000_000, 100_000_000_000),
        }),
      )
      .max(500, "Harga khusus maksimal 500 unit."),
  })
  .superRefine((value, ctx) => {
    if (!value.items.some((item) => item.basePrice !== null)) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "Isi harga dasar minimal satu tipe.",
      });
    }
    if (value.effectiveOn < toJakartaDateString(new Date())) {
      ctx.addIssue({
        code: "custom",
        path: ["effectiveOn"],
        message: "Tanggal mulai berlaku paling cepat hari ini.",
      });
    }
    const seen = new Set<string>();
    value.overrides.forEach((item, index) => {
      if (seen.has(item.unitId)) {
        ctx.addIssue({
          code: "custom",
          path: ["overrides", index, "unitId"],
          message: "Unit ini sudah punya harga khusus.",
        });
      }
      seen.add(item.unitId);
    });
  });
export type PriceListInput = z.input<typeof priceListSchema>;

export const priceListIdSchema = z.object({ id: z.uuid() });

export function effectiveAtFromDate(date: string): string {
  return `${date}T00:00:00+07:00`;
}
export function unitCode(block: string, number: string): string {
  return `${block.trim().toUpperCase()}-${number.trim().toUpperCase()}`;
}
