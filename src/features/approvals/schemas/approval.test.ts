import { describe, expect, it } from "vitest";
import { signatureSchema } from "./approval";

const USER = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

describe("tanda tangan persetujuan", () => {
  it("metode wajah wajib membawa foto dari folder tanda tangan", () => {
    const missing = signatureSchema.safeParse({ method: "wajah" });
    expect(missing.error?.issues[0]?.message).toBe("Ambil foto wajah dulu untuk menandatangani.");
    const wrongFolder = signatureSchema.safeParse({
      method: "wajah",
      photoPath: `${USER}/2026-12-05/masuk-1.webp`,
    });
    expect(wrongFolder.error?.issues[0]?.message).toBe("Foto wajah tidak valid.");
    expect(
      signatureSchema.safeParse({
        method: "wajah",
        photoPath: `${USER}/tanda-tangan/tanda_tangan-1.webp`,
      }).success,
    ).toBe(true);
  });

  it("password cadangan dan sidik jari tetap divalidasi", () => {
    expect(signatureSchema.safeParse({ method: "cadangan" }).error?.issues[0]?.message).toBe(
      "Masukkan password akun Anda.",
    );
    expect(signatureSchema.safeParse({ method: "biometrik" }).error?.issues[0]?.message).toBe(
      "Sentuh sidik jari dulu untuk menandatangani.",
    );
  });
});
