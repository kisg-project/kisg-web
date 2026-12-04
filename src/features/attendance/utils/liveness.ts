import { FLASH_MIN_PASS, FLASH_MIN_SHIFT, type FlashColor } from "@/config/attendance";

export type Rgb = readonly [number, number, number];

export function averageRgb(pixels: Uint8ClampedArray): Rgb {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    r += pixels[index] ?? 0;
    g += pixels[index + 1] ?? 0;
    b += pixels[index + 2] ?? 0;
    count += 1;
  }
  return count === 0 ? [0, 0, 0] : [r / count, g / count, b / count];
}

export function chroma([r, g, b]: Rgb): Rgb {
  const sum = r + g + b;
  return sum === 0 ? [1 / 3, 1 / 3, 1 / 3] : [r / sum, g / sum, b / sum];
}

function shiftOf(color: FlashColor, sample: Rgb, mean: Rgb): number {
  const [r, g, b] = chroma(sample);
  const [mr, mg, mb] = mean;
  if (color === "merah") return r - mr;
  if (color === "hijau") return g - mg;
  if (color === "biru") return b - mb;
  return mb - b;
}

export interface LivenessResult {
  passed: boolean;
  hits: number;
  shifts: Record<FlashColor, number>;
}

export function evaluateFlashes(samples: Record<FlashColor, Rgb>): LivenessResult {
  const colors = Object.keys(samples) as FlashColor[];
  const ratios = colors.map((color) => chroma(samples[color]));
  const mean: Rgb = [0, 1, 2].map(
    (channel) => ratios.reduce((sum, ratio) => sum + (ratio[channel] ?? 0), 0) / ratios.length,
  ) as unknown as Rgb;
  const shifts = Object.fromEntries(
    colors.map((color) => [color, shiftOf(color, samples[color], mean)]),
  ) as Record<FlashColor, number>;
  const hits = colors.filter((color) => shifts[color] >= FLASH_MIN_SHIFT).length;
  return { passed: hits >= FLASH_MIN_PASS, hits, shifts };
}

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = copy[index] as T;
    copy[index] = copy[swap] as T;
    copy[swap] = current;
  }
  return copy;
}

export function capturedAtIso(
  serverNowMs: number,
  anchorPerf: number,
  capturePerf: number,
): string {
  return new Date(serverNowMs + Math.max(0, capturePerf - anchorPerf)).toISOString();
}
