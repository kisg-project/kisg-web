import { z } from "zod";

export type SiteplanPoint = readonly [number, number];

export interface SiteplanImage {
  url: string;
  width: number;
  height: number;
}

export const SITEPLAN_MIN_POINTS = 3;
export const SITEPLAN_MAX_POINTS = 16;

const coordinate = z.number().min(0).max(1);
export const siteplanPointsSchema = z
  .array(z.tuple([coordinate, coordinate]))
  .min(SITEPLAN_MIN_POINTS, "Tandai minimal 3 titik sudut kavling.")
  .max(SITEPLAN_MAX_POINTS, "Tandai maksimal 16 titik sudut kavling.");

export function parseSiteplanPoints(value: unknown): SiteplanPoint[] | null {
  const result = siteplanPointsSchema.safeParse(value);
  return result.success ? result.data : null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function normalizePoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): SiteplanPoint {
  if (rect.width <= 0 || rect.height <= 0) return [0, 0];
  return [
    round(clamp((clientX - rect.left) / rect.width), 4),
    round(clamp((clientY - rect.top) / rect.height), 4),
  ];
}

export function toPolygonPoints(
  points: readonly SiteplanPoint[],
  width: number,
  height: number,
): string {
  return points
    .map(([x, y]) => `${String(round(x * width, 1))},${String(round(y * height, 1))}`)
    .join(" ");
}

export function polygonCenter(points: readonly SiteplanPoint[]): SiteplanPoint {
  if (points.length === 0) return [0, 0];
  const sum = points.reduce<[number, number]>(
    (total, [x, y]) => [total[0] + x, total[1] + y],
    [0, 0],
  );
  return [round(sum[0] / points.length, 4), round(sum[1] / points.length, 4)];
}
