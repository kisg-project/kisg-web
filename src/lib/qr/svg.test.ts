import { describe, expect, it } from "vitest";
import { qrSvg } from "./svg";

describe("qrSvg", () => {
  it("membuat SVG yang mengikuti warna teks dan disembunyikan dari pembaca layar", async () => {
    const svg = await qrSvg("https://kisgroup.co.id/buku-tamu/sejahtera-green-village");
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain("currentColor");
    expect(svg).not.toContain("#000000");
  });

  it("isi berbeda menghasilkan pola berbeda", async () => {
    const [first, second] = await Promise.all([
      qrSvg("https://kisgroup.co.id/buku-tamu/a"),
      qrSvg("https://kisgroup.co.id/buku-tamu/b"),
    ]);
    expect(first).not.toBe(second);
  });
});
