import { describe, expect, it } from "vitest";
import type { LpBlock } from "../schemas/blocks";
import { describeLandingPage, landingPageHeadline } from "./seo";

const heroContent = {
  headline: "Rumah dua kamar di Tambun",
  subheadline: undefined,
  ctaLabel: "Minta penawaran",
};
const hero: LpBlock = { id: "h", type: "hero", content: heroContent };
const project = { name: "Sejahtera Green Village", area: "Tambun Selatan", price: 575_000_000 };

describe("SEO landing page", () => {
  it("judul memakai headline hero, atau judul halaman kalau tanpa hero", () => {
    expect(landingPageHeadline({ title: "Kampanye", blocks: [hero] })).toBe(
      "Rumah dua kamar di Tambun",
    );
    expect(landingPageHeadline({ title: "Kampanye", blocks: [] })).toBe("Kampanye");
  });

  it("deskripsi dari isian SEO lebih dulu", () => {
    expect(
      describeLandingPage({ seoDescription: "Deskripsi dari CMS.", blocks: [hero] }, project),
    ).toBe("Deskripsi dari CMS.");
  });

  it("deskripsi otomatis berisi proyek, area, harga ringkas, dan maksimal 160 karakter", () => {
    const text = describeLandingPage({ seoDescription: null, blocks: [hero] }, project);
    expect(text).toBe(
      "Sejahtera Green Village, Tambun Selatan. Harga mulai Rp 570 jutaan. Minta penawaran lewat WhatsApp.",
    );
    const long = describeLandingPage(
      {
        seoDescription: null,
        blocks: [
          { id: "h", type: "hero", content: { ...heroContent, subheadline: "a".repeat(220) } },
        ],
      },
      project,
    );
    expect(long.length).toBe(160);
    expect(long.endsWith("...")).toBe(true);
  });
});
