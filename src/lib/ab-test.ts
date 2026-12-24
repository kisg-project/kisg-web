export const AB_COOKIE = "kis_lpv";
export const AB_BUCKETS = 100;
export const AB_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

const SEED_PATTERN = /^[a-f0-9]{16,64}$/;

export function isAbSeed(value: string | null | undefined): value is string {
  return typeof value === "string" && SEED_PATTERN.test(value);
}

export function newAbSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function abBucket(seed: string, key: string): number {
  let hash = 0x811c9dc5;
  for (const char of `${seed}:${key}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % AB_BUCKETS;
}

export function parseAbBucket(value: string): number | null {
  if (!/^\d{1,2}$/.test(value)) return null;
  const bucket = Number(value);
  return bucket < AB_BUCKETS ? bucket : null;
}

export function pickWeighted<T extends { weight: number }>(
  items: readonly T[],
  bucket: number,
): T | undefined {
  const active = items.filter((item) => item.weight > 0);
  if (active.length === 0) return items[0];
  const total = active.reduce((sum, item) => sum + item.weight, 0);
  const point = ((bucket + 0.5) / AB_BUCKETS) * total;
  let reached = 0;
  for (const item of active) {
    reached += item.weight;
    if (point < reached) return item;
  }
  return active.at(-1);
}

export function weightShares(items: readonly { weight: number }[]): number[] {
  const total = items.reduce((sum, item) => sum + Math.max(item.weight, 0), 0);
  if (total === 0) return items.map((_, index) => (index === 0 ? 100 : 0));
  return items.map((item) => Math.round((Math.max(item.weight, 0) / total) * 100));
}
