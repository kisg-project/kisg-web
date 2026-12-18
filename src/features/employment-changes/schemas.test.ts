import { describe, expect, it } from "vitest";
import { toJakartaDateString } from "@/lib/format";
import { cancelChangeSchema, changeSchema } from "./schemas";

const USER = "6a1c3c0e-6f7a-4d5b-9c11-2b0f1a7c9d01";
const POSITION = "6a1c3c0e-6f7a-4d5b-9c11-2b0f1a7c9d02";
const today = toJakartaDateString(new Date());

const base = {
  userId: USER,
  kind: "promosi" as const,
  effectiveOn: today,
  changePosition: true,
  toPositionId: POSITION,
  changeLocation: false,
  toLocationId: null,
  changeManager: false,
  toManagerId: null,
  changeSalary: false,
  toBaseSalary: null,
  toAllowance: null,
  reason: "Kinerja dua kuartal di atas target.",
};

const messages = (input: unknown) => {
  const result = changeSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("changeSchema", () => {
  it("menerima promosi dengan jabatan baru", () => {
    expect(changeSchema.safeParse(base).success).toBe(true);
  });

  it("menolak tanggal berlaku sebelum hari ini", () => {
    expect(messages({ ...base, effectiveOn: "2020-01-01" })).toContain(
      "Tanggal berlaku paling cepat hari ini.",
    );
  });

  it("promosi wajib memilih jabatan baru", () => {
    expect(messages({ ...base, toPositionId: null })).toContain("Pilih jabatan baru.");
  });

  it("penyesuaian gaji hanya mengubah gaji", () => {
    expect(
      messages({
        ...base,
        kind: "penyesuaian_gaji",
        changeSalary: true,
        toBaseSalary: 1,
        toAllowance: 0,
      }),
    ).toContain("Penyesuaian gaji hanya mengubah gaji.");
    expect(
      changeSchema.safeParse({
        ...base,
        kind: "penyesuaian_gaji",
        changePosition: false,
        toPositionId: null,
        changeSalary: true,
        toBaseSalary: 6_000_000,
        toAllowance: 500_000,
      }).success,
    ).toBe(true);
  });

  it("mutasi wajib mengubah jabatan, lokasi, atau atasan", () => {
    expect(
      messages({
        ...base,
        kind: "mutasi",
        changePosition: false,
        toPositionId: null,
        changeSalary: true,
        toBaseSalary: 1,
        toAllowance: 1,
      }),
    ).toContain("Pilih jabatan, lokasi, atau atasan baru.");
  });

  it("gaji baru wajib diisi saat gaji berubah", () => {
    const found = messages({ ...base, changeSalary: true });
    expect(found).toContain("Isi gaji pokok baru.");
    expect(found).toContain("Isi tunjangan baru.");
  });

  it("atasan tidak boleh karyawan itu sendiri", () => {
    expect(messages({ ...base, changeManager: true, toManagerId: USER })).toContain(
      "Atasan tidak boleh karyawan itu sendiri.",
    );
  });

  it("alasan minimal 5 karakter dan catatan kosong menjadi null", () => {
    expect(messages({ ...base, reason: "ok" })).toContain("Tulis alasan minimal 5 karakter.");
    const parsed = changeSchema.parse({ ...base, note: "  " });
    expect(parsed.note).toBeNull();
  });
});

describe("cancelChangeSchema", () => {
  it("wajib alasan minimal 5 karakter", () => {
    expect(cancelChangeSchema.safeParse({ id: USER, note: "batal" }).success).toBe(true);
    expect(cancelChangeSchema.safeParse({ id: USER, note: "x" }).success).toBe(false);
  });
});
