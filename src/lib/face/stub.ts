import { createHash } from "node:crypto";
import { normalize } from "./math";

export function stubEmbedding(seed: string): Float32Array {
  const values: number[] = [];
  for (let block = 0; values.length < 128; block += 1) {
    const digest = createHash("sha256")
      .update(`${seed}:${String(block)}`)
      .digest();
    for (const byte of digest) values.push(byte / 127.5 - 1);
  }
  return normalize(values.slice(0, 128));
}
