import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/utils/slug";
import { LP_BLOCK_TYPES, type LpBlockType } from "./blocks";

export const LP_STATUSES = ["draft", "terjadwal", "terbit", "arsip"] as const;
export type LpStatus = (typeof LP_STATUSES)[number];

export const LP_STATUS_LABEL: Record<LpStatus, string> = {
  draft: "Draf",
  terjadwal: "Terjadwal",
  terbit: "Terbit",
  arsip: "Arsip",
};

export const LP_BLOCK_LABEL: Record<LpBlockType, string> = {
  hero: "Hero dan form singkat",
  keunggulan: "Keunggulan",
  tipe_unit: "Tipe dan harga",
  galeri: "Galeri",
  lokasi: "Lokasi",
  simulasi_kpr: "Simulasi KPR",
  promo: "Promo",
  testimoni: "Testimoni",
  faq: "FAQ",
  form_lead: "Form penawaran",
  cta_wa: "Ajakan WhatsApp",
};

const slug = z
  .string({ error: "Isi slug." })
  .trim()
  .min(3, "Slug minimal 3 karakter.")
  .max(80, "Slug maksimal 80 karakter.")
  .regex(
    SLUG_PATTERN,
    "Slug hanya huruf kecil, angka, dan tanda hubung. Contoh: promo-akhir-tahun.",
  );

const title = z
  .string({ error: "Isi judul." })
  .trim()
  .min(3, "Judul minimal 3 karakter.")
  .max(120, "Judul maksimal 120 karakter.");

export const createLandingPageSchema = z.object({
  title,
  slug,
  projectId: z.uuid({ error: "Pilih proyek." }),
});
export type CreateLandingPageInput = z.input<typeof createLandingPageSchema>;

const optionalLimited = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${String(max)} karakter.`)
    .refine((value) => value === "" || value.length >= min, {
      message: `${label} minimal ${String(min)} karakter, atau kosongkan.`,
    });

export const landingSettingsSchema = z
  .object({
    id: z.uuid(),
    title,
    slug,
    projectId: z.uuid({ error: "Pilih proyek." }),
    status: z.enum(LP_STATUSES),
    publishAt: z.string().trim(),
    seoTitle: optionalLimited(10, 70, "Judul SEO"),
    seoDescription: optionalLimited(50, 160, "Deskripsi SEO"),
    chatEnabled: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.status !== "terjadwal") return;
    if (!value.publishAt || Number.isNaN(Date.parse(value.publishAt))) {
      ctx.addIssue({
        code: "custom",
        path: ["publishAt"],
        message: "Isi tanggal dan jam terbit.",
      });
    }
  });
export type LandingSettingsInput = z.input<typeof landingSettingsSchema>;

export const saveBlockSchema = z.object({
  id: z.uuid().optional(),
  pageId: z.uuid(),
  type: z.enum(LP_BLOCK_TYPES),
  content: z.record(z.string(), z.unknown()),
});

export const reorderBlocksSchema = z.object({
  pageId: z.uuid(),
  ids: z.array(z.uuid()).min(1).max(40),
});

export const LP_VARIANT_STATUSES = ["draft", "terbit"] as const;
export type LpVariantStatus = (typeof LP_VARIANT_STATUSES)[number];
export const LP_VARIANT_STATUS_LABEL: Record<LpVariantStatus, string> = {
  draft: "Draf",
  terbit: "Aktif",
};
export const MAX_LP_VARIANTS = 3;

export const createVariantSchema = z.object({
  parentId: z.uuid(),
  sourceId: z.uuid().optional(),
});
export type CreateVariantInput = z.input<typeof createVariantSchema>;

export const variantSettingsSchema = z.object({
  id: z.uuid(),
  weight: z
    .number({ error: "Isi bobot dengan angka 0 sampai 100." })
    .int("Bobot harus bilangan bulat.")
    .min(0, "Bobot minimal 0.")
    .max(100, "Bobot maksimal 100."),
  status: z.enum(LP_VARIANT_STATUSES).optional(),
});
export type VariantSettingsInput = z.input<typeof variantSettingsSchema>;

export const blockVisibilitySchema = z.object({ id: z.uuid(), visible: z.boolean() });
export const idSchema = z.object({ id: z.uuid() });

export function defaultBlocks(
  projectName: string,
): { type: LpBlockType; content: Record<string, unknown> }[] {
  return [
    {
      type: "hero",
      content: {
        headline: `${projectName}: harga dan unit tersedia`.slice(0, 90),
        ctaLabel: "Minta penawaran",
      },
    },
    { type: "tipe_unit", content: {} },
    { type: "galeri", content: {} },
    { type: "lokasi", content: {} },
    { type: "simulasi_kpr", content: {} },
    { type: "faq", content: {} },
    { type: "form_lead", content: {} },
    { type: "cta_wa", content: { message: `Halo, saya ingin info ${projectName}.` } },
  ];
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
