import { describe, expect, it } from "vitest";
import {
  cancelContractSchema,
  contractSchema,
  contractTemplateSchema,
  declineContractSchema,
  sealContractSchema,
} from "./schemas";

const USER = "8a3c1c52-3f0f-4a61-9a43-3c0d5b1f2a10";
const base = {
  userId: USER,
  status: "kontrak" as const,
  positionName: "Staf marketing",
  startsOn: "2027-01-01",
  endsOn: "2027-12-31",
  baseSalary: 5_000_000,
};

const issue = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => result.error?.issues.map((item) => `${item.path.join(".")}: ${item.message}`) ?? [];

describe("contractSchema", () => {
  it("menerima kontrak lengkap dan mengisi bawaan", () => {
    const result = contractSchema.parse({ ...base, workLocation: "  ", note: "" });
    expect(result.allowance).toBe(0);
    expect(result.workLocation).toBeNull();
    expect(result.note).toBeNull();
  });

  it("mewajibkan tanggal berakhir untuk kontrak, percobaan, dan magang", () => {
    for (const status of ["kontrak", "percobaan", "magang"] as const) {
      const result = contractSchema.safeParse({ ...base, status, endsOn: null });
      expect(issue(result)).toEqual(["endsOn: Isi tanggal berakhir untuk status ini."]);
    }
  });

  it("tidak meminta tanggal berakhir untuk karyawan tetap dan harian", () => {
    expect(contractSchema.safeParse({ ...base, status: "tetap", endsOn: null }).success).toBe(true);
    expect(contractSchema.safeParse({ ...base, status: "harian", endsOn: null }).success).toBe(
      true,
    );
  });

  it("menolak tanggal berakhir sebelum tanggal mulai", () => {
    const result = contractSchema.safeParse({ ...base, endsOn: "2026-12-31" });
    expect(issue(result)).toEqual(["endsOn: Tanggal berakhir tidak boleh sebelum tanggal mulai."]);
  });

  it("membatasi lama kontrak sesuai status", () => {
    expect(issue(contractSchema.safeParse({ ...base, endsOn: "2032-01-01" }))).toEqual([
      "endsOn: Kontrak waktu tertentu paling lama 5 tahun.",
    ]);
    expect(contractSchema.safeParse({ ...base, endsOn: "2031-12-31" }).success).toBe(true);
    expect(
      issue(contractSchema.safeParse({ ...base, status: "percobaan", endsOn: "2027-04-01" })),
    ).toEqual(["endsOn: Masa percobaan paling lama 3 bulan."]);
    expect(
      contractSchema.safeParse({ ...base, status: "percobaan", endsOn: "2027-03-31" }).success,
    ).toBe(true);
    expect(
      issue(contractSchema.safeParse({ ...base, status: "magang", endsOn: "2028-01-01" })),
    ).toEqual(["endsOn: Pemagangan paling lama 1 tahun."]);
  });

  it("menolak gaji minus, berdesimal, atau di atas batas", () => {
    expect(issue(contractSchema.safeParse({ ...base, baseSalary: -1 }))).toEqual([
      "baseSalary: Gaji tidak boleh minus.",
    ]);
    expect(issue(contractSchema.safeParse({ ...base, baseSalary: 1.5 }))).toEqual([
      "baseSalary: Gaji tanpa desimal.",
    ]);
    expect(issue(contractSchema.safeParse({ ...base, allowance: 10_000_000_001 }))).toEqual([
      "allowance: Tunjangan maksimal Rp10 miliar.",
    ]);
  });

  it("mewajibkan karyawan dan jabatan", () => {
    const result = contractSchema.safeParse({ ...base, userId: "", positionName: " a " });
    expect(issue(result)).toEqual([
      "userId: Pilih karyawan.",
      "positionName: Isi jabatan minimal 2 karakter.",
    ]);
  });
});

describe("contractTemplateSchema", () => {
  it("mewajibkan minimal satu pasal yang valid", () => {
    expect(
      issue(
        contractTemplateSchema.safeParse({
          status: "kontrak",
          title: "Perjanjian kerja",
          clauses: [],
        }),
      ),
    ).toEqual(["clauses: Isi minimal satu pasal."]);
    expect(
      issue(
        contractTemplateSchema.safeParse({
          status: "kontrak",
          title: "Perjanjian kerja",
          clauses: [{ title: "Gaji", body: "pendek" }],
        }),
      ),
    ).toEqual(["clauses.0.body: Isi pasal minimal 10 karakter."]);
  });

  it("membatasi jumlah pasal", () => {
    const clauses = Array.from({ length: 31 }, () => ({
      title: "Pasal",
      body: "Isi pasal yang cukup.",
    }));
    expect(
      issue(
        contractTemplateSchema.safeParse({ status: "tetap", title: "Perjanjian kerja", clauses }),
      ),
    ).toEqual(["clauses: Pasal maksimal 30."]);
  });
});

describe("alasan dan meterai", () => {
  it("mewajibkan alasan batal dan tolak", () => {
    expect(issue(cancelContractSchema.safeParse({ id: USER, note: "x" }))).toEqual([
      "note: Tulis alasan pembatalan minimal 5 karakter.",
    ]);
    expect(issue(declineContractSchema.safeParse({ id: USER, note: "" }))).toEqual([
      "note: Tulis bagian yang perlu diperbaiki, minimal 5 karakter.",
    ]);
  });

  it("hanya menerima PDF di folder karyawan dengan nomor seri meterai", () => {
    const path = `${USER}/${USER}.pdf`;
    expect(
      sealContractSchema.safeParse({ id: USER, path, size: 1000, meteraiSerial: "ABC12345" })
        .success,
    ).toBe(true);
    expect(
      issue(
        sealContractSchema.safeParse({
          id: USER,
          path: "../x.pdf",
          size: 1000,
          meteraiSerial: "ABC12345",
        }),
      ),
    ).toEqual(["path: Unggah ulang PDF kontrak."]);
    expect(
      issue(
        sealContractSchema.safeParse({ id: USER, path, size: 6 * 1024 * 1024, meteraiSerial: "" }),
      ),
    ).toEqual(["size: Ukuran PDF maksimal 5 MB.", "meteraiSerial: Isi nomor seri meterai."]);
  });
});
