import { describe, expect, it } from "vitest";
import type { LpBlock } from "../schemas/blocks";
import { chooseVariant, variantLabel } from "./variants";

const blocks: LpBlock[] = [];

describe("chooseVariant", () => {
  it("memakai versi utama kalau tidak ada varian", () => {
    const page = { id: "a1", blocks, variants: [{ id: "a1", key: "a", weight: 100, blocks }] };
    for (const bucket of [0, 42, 99]) expect(chooseVariant(page, bucket).id).toBe("a1");
  });

  it("membagi pengunjung sesuai bobot", () => {
    const page = {
      id: "a1",
      blocks,
      variants: [
        { id: "a1", key: "a", weight: 50, blocks },
        { id: "b1", key: "b", weight: 50, blocks },
      ],
    };
    expect(chooseVariant(page, 10).key).toBe("a");
    expect(chooseVariant(page, 80).key).toBe("b");
  });

  it("kembali ke versi utama kalau daftar varian kosong", () => {
    expect(chooseVariant({ id: "a1", blocks, variants: [] }, 5)).toEqual({
      id: "a1",
      key: "a",
      weight: 100,
      blocks,
    });
  });
});

describe("variantLabel", () => {
  it("memberi nama yang mudah dibaca", () => {
    expect(variantLabel("a")).toBe("Versi utama");
    expect(variantLabel("b")).toBe("Varian B");
  });
});
