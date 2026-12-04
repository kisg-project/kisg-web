import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { cosine } from "./math";
import { stubEmbedding } from "./stub";
import { openTemplate, sealTemplate } from "./template";

const KEY = randomBytes(32).toString("base64");

describe("sidik wajah terenkripsi", () => {
  it("dibuka kembali utuh dengan kunci yang sama", () => {
    const embedding = stubEmbedding("karyawan-a");
    const sealed = sealTemplate(embedding, KEY);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain(String(embedding[0]));
    expect(Array.from(openTemplate(sealed, KEY))).toEqual(Array.from(embedding));
  });

  it("enkripsi berbeda setiap kali walau isinya sama", () => {
    const embedding = stubEmbedding("karyawan-a");
    expect(sealTemplate(embedding, KEY)).not.toBe(sealTemplate(embedding, KEY));
  });

  it("kunci salah, isi diubah, dan format asing ditolak", () => {
    const sealed = sealTemplate(stubEmbedding("karyawan-a"), KEY);
    expect(() => openTemplate(sealed, randomBytes(32).toString("base64"))).toThrow();
    const parts = sealed.split(".");
    const tampered = [...parts.slice(0, 3), Buffer.from("ubah").toString("base64")].join(".");
    expect(() => openTemplate(tampered, KEY)).toThrow();
    expect(() => openTemplate("v2.a.b.c", KEY)).toThrow(/tidak dikenal/);
    expect(() =>
      sealTemplate(stubEmbedding("x"), Buffer.from("pendek").toString("base64")),
    ).toThrow(/32 byte/);
  });
});

describe("sidik wajah mode uji", () => {
  it("benih sama menghasilkan sidik sama, benih beda jauh berbeda", () => {
    expect(stubEmbedding("a")).toHaveLength(128);
    expect(cosine(stubEmbedding("a"), stubEmbedding("a"))).toBeCloseTo(1, 6);
    expect(Math.abs(cosine(stubEmbedding("a"), stubEmbedding("b")))).toBeLessThan(0.45);
  });
});
