import { pickWeighted } from "@/lib/ab-test";
import type { LandingPage, LandingVariant } from "../queries/public";

export function chooseVariant(
  page: Pick<LandingPage, "id" | "blocks" | "variants">,
  bucket: number,
): LandingVariant {
  return (
    pickWeighted(page.variants, bucket) ?? {
      id: page.id,
      key: "a",
      weight: 100,
      blocks: page.blocks,
    }
  );
}

export function variantLabel(key: string): string {
  return key === "a" ? "Versi utama" : `Varian ${key.toUpperCase()}`;
}
