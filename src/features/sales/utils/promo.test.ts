import { describe, expect, it } from "vitest";
import { promoLabel, promoValueLabel } from "./promo";

describe("label promo", () => {
  it("nominal memakai rupiah", () => {
    expect(
      promoLabel({ name: "Promo Akhir Tahun", kind: "nominal", amount: 3_000_000, percent: null }),
    ).toBe("Promo Akhir Tahun, Rp 3.000.000");
  });

  it("persen memakai koma desimal", () => {
    expect(promoValueLabel({ kind: "persen", amount: null, percent: 2.5 })).toBe("2,5%");
  });

  it("nilai kosong dianggap nol", () => {
    expect(promoValueLabel({ kind: "nominal", amount: null, percent: null })).toBe("Rp 0");
    expect(promoValueLabel({ kind: "persen", amount: null, percent: null })).toBe("0%");
  });
});
