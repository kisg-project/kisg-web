import { describe, expect, it } from "vitest";
import {
  normalizePoint,
  parseSiteplanPoints,
  polygonCenter,
  siteplanPointsSchema,
  toPolygonPoints,
} from "./siteplan";

const square = [
  [0.1, 0.1],
  [0.3, 0.1],
  [0.3, 0.3],
  [0.1, 0.3],
] as const;

describe("parseSiteplanPoints", () => {
  it("menerima 3 sampai 16 titik di dalam gambar", () => {
    expect(parseSiteplanPoints(square)).toEqual(square);
    expect(parseSiteplanPoints(null)).toBeNull();
    expect(parseSiteplanPoints([[0.1, 0.1]])).toBeNull();
    expect(parseSiteplanPoints([...square, [1.2, 0.4]])).toBeNull();
    expect(parseSiteplanPoints(Array.from({ length: 17 }, () => [0.5, 0.5]))).toBeNull();
  });

  it("pesan kesalahan jumlah titik", () => {
    expect(siteplanPointsSchema.safeParse([[0, 0]]).error?.issues[0]?.message).toBe(
      "Tandai minimal 3 titik sudut kavling.",
    );
  });
});

describe("normalizePoint", () => {
  const rect = { left: 100, top: 50, width: 400, height: 200 };

  it("mengubah titik layar menjadi posisi relatif gambar", () => {
    expect(normalizePoint(300, 150, rect)).toEqual([0.5, 0.5]);
    expect(normalizePoint(133.33, 50, rect)).toEqual([0.0833, 0]);
  });

  it("titik di luar gambar dijepit ke tepi", () => {
    expect(normalizePoint(0, 400, rect)).toEqual([0, 1]);
    expect(normalizePoint(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual([0, 0]);
  });
});

describe("geometri poligon", () => {
  it("titik poligon dalam piksel gambar", () => {
    expect(toPolygonPoints(square, 1000, 500)).toBe("100,50 300,50 300,150 100,150");
  });

  it("titik tengah untuk label", () => {
    expect(polygonCenter(square)).toEqual([0.2, 0.2]);
    expect(polygonCenter([])).toEqual([0, 0]);
  });
});
