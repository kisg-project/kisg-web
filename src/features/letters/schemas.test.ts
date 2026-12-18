import { describe, expect, it } from "vitest";
import {
  letterRejectSchema,
  letterRequestSchema,
  letterSubmitSchema,
  letterTypeSchema,
} from "./schemas";

const ID = "6f1c0f3e-3d6a-4f7e-9c1a-2b3c4d5e6f70";

const request = {
  typeId: ID,
  userId: null,
  purpose: "Pengajuan KPR ke bank",
  needsAssignment: false,
  destination: "",
  taskStartsOn: "",
  taskEndsOn: "",
};

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe("letterRequestSchema", () => {
  it("menerima permintaan tanpa tugas", () => {
    expect(letterRequestSchema.safeParse(request).success).toBe(true);
  });

  it("menolak keperluan terlalu pendek", () => {
    expect(messages(letterRequestSchema.safeParse({ ...request, purpose: "KPR" }))).toContain(
      "Tulis keperluan surat minimal 5 karakter.",
    );
  });

  it("mewajibkan tempat dan tanggal untuk surat tugas", () => {
    const result = letterRequestSchema.safeParse({ ...request, needsAssignment: true });
    expect(messages(result)).toEqual([
      "Isi tempat tugas minimal 2 karakter.",
      "Pilih tanggal mulai tugas.",
      "Pilih tanggal selesai tugas.",
    ]);
  });

  it("menolak tanggal selesai sebelum mulai", () => {
    const result = letterRequestSchema.safeParse({
      ...request,
      needsAssignment: true,
      destination: "Proyek Tambun",
      taskStartsOn: "2026-12-20",
      taskEndsOn: "2026-12-18",
    });
    expect(messages(result)).toEqual(["Tanggal selesai tidak boleh sebelum tanggal mulai."]);
  });

  it("menerima surat tugas yang lengkap", () => {
    const result = letterRequestSchema.safeParse({
      ...request,
      needsAssignment: true,
      destination: "Proyek Tambun",
      taskStartsOn: "2026-12-20",
      taskEndsOn: "2026-12-22",
    });
    expect(result.success).toBe(true);
  });
});

describe("letterSubmitSchema", () => {
  it("menolak isian template yang tersisa", () => {
    const result = letterSubmitSchema.safeParse({
      id: ID,
      body: "Yang bertanda tangan menerangkan bahwa {nama} adalah karyawan.",
    });
    expect(messages(result)).toContain("Masih ada isian template yang belum terisi.");
  });

  it("menerima isi surat yang sudah terisi", () => {
    const result = letterSubmitSchema.safeParse({
      id: ID,
      body: "Yang bertanda tangan menerangkan bahwa Rina Lestari adalah karyawan.",
    });
    expect(result.success).toBe(true);
  });
});

describe("letterRejectSchema", () => {
  it("mewajibkan alasan minimal 5 karakter", () => {
    expect(messages(letterRejectSchema.safeParse({ id: ID, note: "no" }))).toContain(
      "Tulis alasan penolakan minimal 5 karakter.",
    );
  });
});

describe("letterTypeSchema", () => {
  const type = {
    id: null,
    name: "Surat keterangan domisili kerja",
    body: "Menerangkan bahwa {nama} bekerja di {perusahaan}.",
    subject: "aktif" as const,
    needsAssignment: false,
    selfService: true,
  };

  it("menerima template dengan isian yang dikenal", () => {
    expect(letterTypeSchema.safeParse(type).success).toBe(true);
  });

  it("menolak isian yang tidak dikenal", () => {
    const result = letterTypeSchema.safeParse({ ...type, body: "Menerangkan bahwa {alamat} ada." });
    expect(messages(result)).toContain("Ada isian yang tidak dikenal. Pakai isian dari daftar.");
  });

  it("menolak permintaan mandiri untuk karyawan yang sudah keluar", () => {
    const result = letterTypeSchema.safeParse({ ...type, subject: "keluar" });
    expect(messages(result)).toContain("Surat untuk karyawan yang sudah keluar dibuat oleh HR.");
  });
});
