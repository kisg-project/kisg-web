import { describe, expect, it } from "vitest";
import { certificateTypeSchema, positionCertificatesSchema } from "./schemas";

const ID = "6f1c2a7e-3b4d-4c5e-8f90-1a2b3c4d5e6f";

describe("certificateTypeSchema", () => {
  const base = { name: "Ahli K3 Umum", issuer: "Kemnaker", validMonths: 36, description: "" };

  it("menerima jenis sertifikat yang lengkap", () => {
    expect(certificateTypeSchema.safeParse(base).success).toBe(true);
    expect(
      certificateTypeSchema.safeParse({ ...base, validMonths: null, issuer: "" }).success,
    ).toBe(true);
  });

  it("menolak nama terlalu pendek", () => {
    const result = certificateTypeSchema.safeParse({ ...base, name: "K3" });
    expect(result.error?.issues[0]?.message).toBe("Isi nama sertifikat minimal 3 karakter.");
  });

  it("menolak masa berlaku di luar 1 sampai 120 bulan atau bukan angka", () => {
    expect(certificateTypeSchema.safeParse({ ...base, validMonths: 0 }).success).toBe(false);
    expect(certificateTypeSchema.safeParse({ ...base, validMonths: 121 }).success).toBe(false);
    const nan = certificateTypeSchema.safeParse({ ...base, validMonths: Number.NaN });
    expect(nan.error?.issues[0]?.message).toBe("Isi masa berlaku dengan angka bulan.");
  });

  it("menolak penerbit satu huruf", () => {
    expect(certificateTypeSchema.safeParse({ ...base, issuer: "K" }).success).toBe(false);
  });
});

describe("positionCertificatesSchema", () => {
  it("menerima daftar kosong untuk menghapus semua kewajiban", () => {
    expect(positionCertificatesSchema.safeParse({ positionId: ID, typeIds: [] }).success).toBe(
      true,
    );
  });

  it("menolak lebih dari 20 sertifikat", () => {
    const result = positionCertificatesSchema.safeParse({
      positionId: ID,
      typeIds: Array.from({ length: 21 }, () => ID),
    });
    expect(result.error?.issues[0]?.message).toBe("Paling banyak 20 sertifikat wajib per jabatan.");
  });
});
