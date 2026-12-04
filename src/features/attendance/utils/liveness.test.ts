import { describe, expect, it } from "vitest";
import { averageRgb, capturedAtIso, chroma, evaluateFlashes, shuffled, type Rgb } from "./liveness";

const skin: Rgb = [180, 130, 110];

function lit(base: Rgb, light: Rgb, strength: number): Rgb {
  return base.map((value, index) => value + (light[index] ?? 0) * strength) as unknown as Rgb;
}

describe("evaluateFlashes", () => {
  it("lolos saat wajah memantulkan warna layar", () => {
    const result = evaluateFlashes({
      merah: lit(skin, [255, 0, 0], 0.12),
      kuning: lit(skin, [255, 214, 0], 0.12),
      hijau: lit(skin, [0, 230, 64], 0.12),
      biru: lit(skin, [0, 72, 255], 0.12),
    });
    expect(result.passed).toBe(true);
    expect(result.hits).toBe(4);
  });

  it("gagal saat warna tidak berubah, misal foto di layar lain", () => {
    const result = evaluateFlashes({ merah: skin, kuning: skin, hijau: skin, biru: skin });
    expect(result.passed).toBe(false);
    expect(result.hits).toBe(0);
  });

  it("gagal saat pantulan terbalik dari warna yang ditampilkan", () => {
    const result = evaluateFlashes({
      merah: lit(skin, [0, 72, 255], 0.12),
      kuning: lit(skin, [0, 230, 64], 0.12),
      hijau: lit(skin, [255, 0, 0], 0.12),
      biru: lit(skin, [255, 214, 0], 0.12),
    });
    expect(result.passed).toBe(false);
  });
});

describe("bantu warna", () => {
  it("menghitung rata-rata piksel RGBA", () => {
    expect(averageRgb(new Uint8ClampedArray([10, 20, 30, 255, 30, 40, 50, 255]))).toEqual([
      20, 30, 40,
    ]);
    expect(averageRgb(new Uint8ClampedArray())).toEqual([0, 0, 0]);
  });

  it("chroma gelap total tidak membagi nol", () => {
    expect(chroma([0, 0, 0])).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  it("mengacak tanpa kehilangan isi", () => {
    const result = shuffled(["merah", "kuning", "hijau", "biru"], () => 0);
    expect([...result].sort()).toEqual(["biru", "hijau", "kuning", "merah"]);
    expect(result).not.toEqual(["merah", "kuning", "hijau", "biru"]);
  });
});

describe("capturedAtIso", () => {
  it("menghitung jam foto dari jam server, bukan jam HP", () => {
    const server = Date.parse("2026-12-04T01:00:00.000Z");
    expect(capturedAtIso(server, 1_000, 61_000)).toBe("2026-12-04T01:01:00.000Z");
    expect(capturedAtIso(server, 5_000, 1_000)).toBe("2026-12-04T01:00:00.000Z");
  });
});
