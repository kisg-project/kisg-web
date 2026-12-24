import { describe, expect, it } from "vitest";
import { LP_BLOCK_SCHEMAS } from "./blocks";
import { createLandingPageSchema, defaultBlocks, landingSettingsSchema, moveItem } from "./builder";

const base = {
  id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  title: "Promo akhir tahun",
  slug: "promo-akhir-tahun",
  projectId: "4fa85f64-5717-4562-b3fc-2c963f66afa7",
  status: "draft" as const,
  publishAt: "",
  seoTitle: "",
  seoDescription: "",
  chatEnabled: false,
};

describe("moveItem", () => {
  it("memindah item ke posisi baru tanpa mengubah daftar asal", () => {
    const list = ["a", "b", "c", "d"];
    expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });

  it("posisi di luar daftar atau sama tidak mengubah urutan", () => {
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], -1, 0)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
});

describe("defaultBlocks", () => {
  it("setiap blok bawaan lolos schema bloknya dan judul hero dipotong 90 karakter", () => {
    const blocks = defaultBlocks("Sejahtera Green Village ".repeat(5));
    for (const block of blocks) {
      expect(LP_BLOCK_SCHEMAS[block.type].safeParse(block.content).success).toBe(true);
    }
    expect(String(blocks[0]?.content.headline).length).toBeLessThanOrEqual(90);
  });
});

describe("schema landing page", () => {
  it("slug wajib huruf kecil dan tanda hubung", () => {
    const result = createLandingPageSchema.safeParse({ ...base, slug: "Promo Akhir" });
    expect(result.error?.issues[0]?.message).toMatch(/huruf kecil/);
  });

  it("SEO boleh kosong, tapi kalau diisi harus cukup panjang", () => {
    expect(landingSettingsSchema.safeParse(base).success).toBe(true);
    const short = landingSettingsSchema.safeParse({ ...base, seoTitle: "Promo" });
    expect(short.error?.issues[0]?.message).toBe("Judul SEO minimal 10 karakter, atau kosongkan.");
  });

  it("status terjadwal wajib tanggal yang valid", () => {
    const result = landingSettingsSchema.safeParse({
      ...base,
      status: "terjadwal",
      publishAt: "besok",
    });
    expect(result.error?.issues[0]?.path).toEqual(["publishAt"]);
  });
});
