import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

export type LpBlockType = Database["public"]["Enums"]["lp_block_type"];

export const LP_BLOCK_TYPES = [
  "hero",
  "keunggulan",
  "tipe_unit",
  "galeri",
  "lokasi",
  "simulasi_kpr",
  "promo",
  "testimoni",
  "faq",
  "form_lead",
  "cta_wa",
] as const satisfies readonly LpBlockType[];

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: `Isi ${label}.` })
    .trim()
    .min(min, `${label} minimal ${String(min)} karakter.`)
    .max(max, `${label} maksimal ${String(max)} karakter.`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${String(max)} karakter.`)
    .optional()
    .transform((value) => value || undefined);

const title = (fallback: string) => text(3, 90, "Judul").default(fallback);

export const LP_BLOCK_SCHEMAS = {
  hero: z.object({
    headline: text(10, 90, "Judul utama"),
    subheadline: optionalText(220, "Keterangan"),
    imageId: z.uuid().optional(),
    ctaLabel: text(3, 30, "Label tombol").default("Minta penawaran"),
  }),
  keunggulan: z.object({
    title: title("Kenapa memilih unit ini"),
    items: z
      .array(z.object({ title: text(3, 60, "Judul poin"), text: text(10, 220, "Isi poin") }))
      .min(1, "Tambah minimal satu poin.")
      .max(6, "Maksimal 6 poin."),
  }),
  tipe_unit: z.object({ title: title("Tipe dan harga") }),
  galeri: z.object({ title: title("Galeri") }),
  lokasi: z.object({ title: title("Lokasi dan akses") }),
  simulasi_kpr: z.object({ title: title("Simulasi cicilan KPR") }),
  promo: z.object({
    title: title("Promo"),
    text: text(10, 400, "Isi promo"),
    endsOn: z.iso.date({ error: "Tanggal berakhir tidak valid." }).optional(),
    terms: optionalText(600, "Syarat promo"),
  }),
  testimoni: z.object({
    title: title("Kata pembeli"),
    items: z
      .array(
        z.object({
          name: text(2, 60, "Nama"),
          detail: optionalText(80, "Keterangan"),
          quote: text(10, 400, "Kutipan"),
        }),
      )
      .min(1, "Tambah minimal satu testimoni.")
      .max(6, "Maksimal 6 testimoni."),
  }),
  faq: z.object({
    title: title("Pertanyaan umum"),
    items: z
      .array(z.object({ question: text(5, 160, "Pertanyaan"), answer: text(5, 800, "Jawaban") }))
      .max(12, "Maksimal 12 pertanyaan.")
      .default([]),
  }),
  form_lead: z.object({
    title: title("Minta penawaran"),
    description: optionalText(220, "Keterangan"),
  }),
  cta_wa: z.object({
    title: title("Tanya langsung ke marketing"),
    text: optionalText(220, "Keterangan"),
    message: text(5, 300, "Pesan WhatsApp").default("Halo, saya ingin info unit dan harga."),
  }),
} satisfies Record<LpBlockType, z.ZodType>;

export type LpBlockContent<T extends LpBlockType> = z.output<(typeof LP_BLOCK_SCHEMAS)[T]>;

export type LpBlock = {
  [T in LpBlockType]: { id: string; type: T; content: LpBlockContent<T> };
}[LpBlockType];

export function parseLpBlock(row: {
  id: string;
  type: LpBlockType;
  content: unknown;
}): LpBlock | null {
  const result = LP_BLOCK_SCHEMAS[row.type].safeParse(row.content);
  if (!result.success) return null;
  return { id: row.id, type: row.type, content: result.data } as LpBlock;
}
