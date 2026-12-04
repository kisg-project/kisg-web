import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { faceEmbedding } from "./engine";
import { cosine, MATCH_THRESHOLD } from "./math";

describe("mesin wajah dengan model asli", () => {
  it("foto orang yang sama cocok, foto tanpa wajah ditolak", async () => {
    const [desktop, mobile] = await Promise.all([
      readFile("public/images/banners/konsultasi-desktop.webp").then(faceEmbedding),
      readFile("public/images/banners/konsultasi-mobile.webp").then(faceEmbedding),
    ]);
    expect(desktop.kind).toBe("ok");
    expect(mobile.kind).toBe("ok");
    if (desktop.kind !== "ok" || mobile.kind !== "ok") return;
    expect(desktop.embedding).toHaveLength(128);
    expect(cosine(desktop.embedding, mobile.embedding)).toBeGreaterThan(MATCH_THRESHOLD);

    const blank = await sharp({
      create: { width: 400, height: 500, channels: 3, background: { r: 120, g: 130, b: 140 } },
    })
      .webp()
      .toBuffer();
    expect(await faceEmbedding(blank)).toEqual({ kind: "tidak_ada_wajah" });
  }, 120_000);
});
