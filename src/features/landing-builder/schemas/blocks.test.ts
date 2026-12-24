import { describe, expect, it } from "vitest";
import { LP_BLOCK_SCHEMAS, LP_BLOCK_TYPES, parseLpBlock } from "./blocks";

describe("schema blok landing page", () => {
  it("setiap tipe enum punya schema", () => {
    expect(Object.keys(LP_BLOCK_SCHEMAS).sort()).toEqual([...LP_BLOCK_TYPES].sort());
  });

  it("blok berbasis data proyek cukup tanpa isi dan memakai judul bawaan", () => {
    expect(parseLpBlock({ id: "a", type: "tipe_unit", content: {} })).toEqual({
      id: "a",
      type: "tipe_unit",
      content: { title: "Tipe dan harga" },
    });
    expect(parseLpBlock({ id: "b", type: "faq", content: {} })?.content).toEqual({
      title: "Pertanyaan umum",
      items: [],
    });
    expect(parseLpBlock({ id: "c", type: "cta_wa", content: {} })?.content).toMatchObject({
      message: "Halo, saya ingin info unit dan harga.",
    });
  });

  it("hero wajib judul utama dan merapikan keterangan kosong", () => {
    expect(parseLpBlock({ id: "h", type: "hero", content: {} })).toBeNull();
    expect(
      parseLpBlock({
        id: "h",
        type: "hero",
        content: { headline: "  Rumah dua kamar di Tambun  ", subheadline: "" },
      })?.content,
    ).toEqual({ headline: "Rumah dua kamar di Tambun", ctaLabel: "Minta penawaran" });
  });

  it("menolak isi yang melewati batas atau kosong", () => {
    const tooMany = Array.from({ length: 7 }, (_, i) => ({
      title: `Poin ${String(i)}`,
      text: "Isi poin yang cukup panjang.",
    }));
    expect(parseLpBlock({ id: "k", type: "keunggulan", content: { items: tooMany } })).toBeNull();
    expect(parseLpBlock({ id: "k", type: "keunggulan", content: { items: [] } })).toBeNull();
    expect(parseLpBlock({ id: "t", type: "testimoni", content: { items: [] } })).toBeNull();
    expect(
      parseLpBlock({
        id: "p",
        type: "promo",
        content: { text: "Diskon DP.", endsOn: "31-01-2027" },
      }),
    ).toBeNull();
    expect(
      parseLpBlock({
        id: "p",
        type: "promo",
        content: { text: "Potongan DP 5 juta.", endsOn: "2027-01-31" },
      })?.content,
    ).toMatchObject({ title: "Promo", endsOn: "2027-01-31" });
  });
});
