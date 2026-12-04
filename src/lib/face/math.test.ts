import { describe, expect, it } from "vitest";
import {
  ALIGN_SIZE,
  alignFace,
  cosine,
  decodeYunet,
  DETECT_SIZE,
  nms,
  normalize,
  pickFace,
  scaleDetection,
  similarityTransform,
  type Detection,
  type Point,
} from "./math";

const TEMPLATE: Point[] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

function face(x: number, y: number, size: number, score = 0.95): Detection {
  return { x, y, width: size, height: size, score, landmarks: TEMPLATE };
}

function emptyOutputs(): Record<string, Float32Array> {
  const outputs: Record<string, Float32Array> = {};
  for (const stride of [8, 16, 32]) {
    const cells = (DETECT_SIZE / stride) ** 2;
    outputs[`cls_${String(stride)}`] = new Float32Array(cells);
    outputs[`obj_${String(stride)}`] = new Float32Array(cells);
    outputs[`bbox_${String(stride)}`] = new Float32Array(cells * 4);
    outputs[`kps_${String(stride)}`] = new Float32Array(cells * 10);
  }
  return outputs;
}

describe("decodeYunet", () => {
  it("membaca kotak dan titik wajah dari sel dengan skor tinggi", () => {
    const outputs = emptyOutputs();
    const cols = DETECT_SIZE / 32;
    const cell = 3 * cols + 4;
    const cls = outputs.cls_32;
    const obj = outputs.obj_32;
    const bbox = outputs.bbox_32;
    const kps = outputs.kps_32;
    if (!cls || !obj || !bbox || !kps) throw new Error("output tidak lengkap");
    cls[cell] = 0.98;
    obj[cell] = 0.98;
    bbox.set([0.5, 0.5, Math.log(4), Math.log(4)], cell * 4);
    kps.set([0.2, 0.3, 0.8, 0.3, 0.5, 0.5, 0.3, 0.8, 0.7, 0.8], cell * 10);
    const [found] = decodeYunet(outputs);
    expect(found?.score).toBeCloseTo(0.98, 5);
    expect(found?.x).toBeCloseTo((4 + 0.5) * 32 - 64, 5);
    expect(found?.width).toBeCloseTo(128, 5);
    expect(found?.landmarks[0]?.[0]).toBeCloseTo((0.2 + 4) * 32, 5);
    expect(found?.landmarks[0]?.[1]).toBeCloseTo((0.3 + 3) * 32, 5);
  });

  it("sel dengan skor rendah diabaikan", () => {
    const outputs = emptyOutputs();
    outputs.cls_8?.fill(0.5);
    outputs.obj_8?.fill(0.5);
    expect(decodeYunet(outputs)).toEqual([]);
  });

  it("output yang hilang ditolak", () => {
    const outputs = emptyOutputs();
    delete outputs.kps_16;
    expect(() => decodeYunet(outputs)).toThrow(/stride 16/);
  });
});

describe("nms dan pickFace", () => {
  it("kotak yang tumpang tindih dibuang, skor tertinggi disimpan", () => {
    const kept = nms([face(0, 0, 100, 0.9), face(5, 5, 100, 0.95), face(300, 300, 50, 0.92)]);
    expect(kept.map((item) => item.score)).toEqual([0.95, 0.92]);
  });

  it("satu wajah besar dipilih", () => {
    expect(pickFace([face(0, 0, 200), face(400, 400, 40)])).toMatchObject({ kind: "ok" });
  });

  it("tanpa wajah dan dua wajah besar dilaporkan", () => {
    expect(pickFace([])).toEqual({ kind: "tidak_ada_wajah" });
    expect(pickFace([face(0, 0, 200), face(300, 0, 180)])).toEqual({ kind: "banyak_wajah" });
  });

  it("skala deteksi dikembalikan ke ukuran foto asli", () => {
    const scaled = scaleDetection(face(10, 20, 30), 2);
    expect(scaled).toMatchObject({ x: 20, y: 40, width: 60, height: 60 });
    expect(scaled.landmarks[0]?.[0]).toBeCloseTo((TEMPLATE[0]?.[0] ?? 0) * 2, 6);
  });
});

describe("penjajaran wajah", () => {
  it("titik yang sudah sesuai template menghasilkan transformasi identitas", () => {
    const [a, b, tx, c, d, ty] = similarityTransform(TEMPLATE);
    expect(a).toBeCloseTo(1, 6);
    expect(b).toBeCloseTo(0, 6);
    expect(tx).toBeCloseTo(0, 6);
    expect(c).toBeCloseTo(0, 6);
    expect(d).toBeCloseTo(1, 6);
    expect(ty).toBeCloseTo(0, 6);
  });

  it("titik yang diperbesar dua kali dan digeser dikembalikan ke template", () => {
    const moved = TEMPLATE.map(([x, y]) => [x * 2 + 50, y * 2 + 30] as const);
    const [a, , tx, , , ty] = similarityTransform(moved);
    expect(a).toBeCloseTo(0.5, 6);
    expect(tx).toBeCloseTo(-25, 6);
    expect(ty).toBeCloseTo(-15, 6);
  });

  it("jumlah titik salah dan titik menumpuk ditolak", () => {
    expect(() => similarityTransform(TEMPLATE.slice(0, 4))).toThrow(/5 titik/);
    expect(() => similarityTransform(TEMPLATE.map(() => [1, 1] as const))).toThrow(/tidak valid/);
  });

  it("foto ditata ulang menjadi 112 x 112 per kanal warna", () => {
    const width = ALIGN_SIZE;
    const rgb = new Uint8Array(width * width * 3);
    for (let i = 0; i < width * width; i += 1) rgb.set([200, 100, 50], i * 3);
    const aligned = alignFace(rgb, width, width, similarityTransform(TEMPLATE));
    const plane = ALIGN_SIZE * ALIGN_SIZE;
    expect(aligned).toHaveLength(plane * 3);
    expect(aligned[plane / 2]).toBeCloseTo(200, 3);
    expect(aligned[plane + plane / 2]).toBeCloseTo(100, 3);
    expect(aligned[plane * 2 + plane / 2]).toBeCloseTo(50, 3);
  });
});

describe("cosine", () => {
  it("vektor sama bernilai 1, berlawanan -1, tegak lurus 0", () => {
    expect(cosine([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 6);
    expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 6);
  });

  it("panjang berbeda ditolak dan vektor nol aman", () => {
    expect(() => cosine([1], [1, 2])).toThrow(/berbeda/);
    expect(Array.from(normalize([0, 0]))).toEqual([0, 0]);
  });
});
