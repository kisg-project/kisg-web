export const DETECT_SIZE = 640;
export const ALIGN_SIZE = 112;
export const MATCH_THRESHOLD = 0.45;

const STRIDES = [8, 16, 32] as const;
const TEMPLATE: readonly (readonly [number, number])[] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export type Point = readonly [number, number];

export interface Detection {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
  landmarks: Point[];
}

export type YunetOutputs = Record<string, Float32Array>;

function at(values: Float32Array, index: number): number {
  return values[index] ?? 0;
}

export function decodeYunet(outputs: YunetOutputs, scoreThreshold = 0.9): Detection[] {
  const found: Detection[] = [];
  for (const stride of STRIDES) {
    const cls = outputs[`cls_${String(stride)}`];
    const obj = outputs[`obj_${String(stride)}`];
    const bbox = outputs[`bbox_${String(stride)}`];
    const kps = outputs[`kps_${String(stride)}`];
    if (!cls || !obj || !bbox || !kps)
      throw new Error(`Output YuNet stride ${String(stride)} tidak ada.`);
    const cols = DETECT_SIZE / stride;
    const rows = DETECT_SIZE / stride;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const score = Math.sqrt(
          Math.min(Math.max(at(cls, i), 0), 1) * Math.min(Math.max(at(obj, i), 0), 1),
        );
        if (score < scoreThreshold) continue;
        const cx = (c + at(bbox, i * 4)) * stride;
        const cy = (r + at(bbox, i * 4 + 1)) * stride;
        const width = Math.exp(at(bbox, i * 4 + 2)) * stride;
        const height = Math.exp(at(bbox, i * 4 + 3)) * stride;
        const landmarks: Point[] = [];
        for (let n = 0; n < 5; n += 1) {
          landmarks.push([
            (at(kps, i * 10 + n * 2) + c) * stride,
            (at(kps, i * 10 + n * 2 + 1) + r) * stride,
          ]);
        }
        found.push({ x: cx - width / 2, y: cy - height / 2, width, height, score, landmarks });
      }
    }
  }
  return nms(found);
}

function iou(a: Detection, b: Detection): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

export function nms(detections: Detection[], threshold = 0.3): Detection[] {
  const sorted = [...detections].sort((a, b) => b.score - a.score);
  const kept: Detection[] = [];
  for (const candidate of sorted) {
    if (kept.every((item) => iou(item, candidate) <= threshold)) kept.push(candidate);
  }
  return kept;
}

export function scaleDetection(detection: Detection, factor: number): Detection {
  return {
    x: detection.x * factor,
    y: detection.y * factor,
    width: detection.width * factor,
    height: detection.height * factor,
    score: detection.score,
    landmarks: detection.landmarks.map(([x, y]) => [x * factor, y * factor] as const),
  };
}

export type FacePick =
  { kind: "ok"; face: Detection } | { kind: "tidak_ada_wajah" } | { kind: "banyak_wajah" };

export function pickFace(detections: Detection[]): FacePick {
  const [first, second] = [...detections].sort((a, b) => b.width * b.height - a.width * a.height);
  if (!first) return { kind: "tidak_ada_wajah" };
  if (second && second.width * second.height > first.width * first.height * 0.3) {
    return { kind: "banyak_wajah" };
  }
  return { kind: "ok", face: first };
}

export type Similarity = readonly [number, number, number, number, number, number];

export function similarityTransform(source: readonly Point[]): Similarity {
  const n = TEMPLATE.length;
  if (source.length !== n) throw new Error("Butuh 5 titik wajah.");
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const [px, py] = source[i] ?? [0, 0];
    const [qx, qy] = TEMPLATE[i] ?? [0, 0];
    sx += px;
    sy += py;
    dx += qx;
    dy += qy;
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;
  let norm = 0;
  let aSum = 0;
  let bSum = 0;
  for (let i = 0; i < n; i += 1) {
    const [px, py] = source[i] ?? [0, 0];
    const [qx, qy] = TEMPLATE[i] ?? [0, 0];
    const x = px - sx;
    const y = py - sy;
    const u = qx - dx;
    const v = qy - dy;
    norm += x * x + y * y;
    aSum += x * u + y * v;
    bSum += x * v - y * u;
  }
  if (norm === 0) throw new Error("Titik wajah tidak valid.");
  const a = aSum / norm;
  const b = bSum / norm;
  return [a, -b, dx - (a * sx - b * sy), b, a, dy - (b * sx + a * sy)];
}

export function alignFace(
  rgb: Uint8Array,
  width: number,
  height: number,
  transform: Similarity,
): Float32Array {
  const [a, , tx, b, , ty] = transform;
  const det = a * a + b * b;
  const plane = ALIGN_SIZE * ALIGN_SIZE;
  const out = new Float32Array(plane * 3);
  const sample = (x: number, y: number, channel: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : (rgb[(y * width + x) * 3 + channel] ?? 0);
  for (let v = 0; v < ALIGN_SIZE; v += 1) {
    for (let u = 0; u < ALIGN_SIZE; u += 1) {
      const ux = u - tx;
      const vy = v - ty;
      const x = (a * ux + b * vy) / det;
      const y = (-b * ux + a * vy) / det;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      for (let channel = 0; channel < 3; channel += 1) {
        const value =
          sample(x0, y0, channel) * (1 - fx) * (1 - fy) +
          sample(x0 + 1, y0, channel) * fx * (1 - fy) +
          sample(x0, y0 + 1, channel) * (1 - fx) * fy +
          sample(x0 + 1, y0 + 1, channel) * fx * fy;
        out[channel * plane + v * ALIGN_SIZE + u] = value;
      }
    }
  }
  return out;
}

export function normalize(vector: ArrayLike<number>): Float32Array {
  let sum = 0;
  for (let i = 0; i < vector.length; i += 1) sum += (vector[i] ?? 0) ** 2;
  const length = Math.sqrt(sum) || 1;
  return Float32Array.from({ length: vector.length }, (_, i) => (vector[i] ?? 0) / length);
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new Error("Panjang sidik wajah berbeda.");
  const x = normalize(a);
  const y = normalize(b);
  let dot = 0;
  for (let i = 0; i < x.length; i += 1) dot += (x[i] ?? 0) * (y[i] ?? 0);
  return dot;
}
