import { describe, expect, it } from "vitest";
import { announcementSchema } from "./schemas";

const base = {
  id: null,
  title: "Libur akhir tahun",
  body: "Kantor libur tanggal 31 Desember.",
  audience: "semua" as const,
  departmentIds: [],
  roles: [],
  locationIds: [],
  mustRead: false,
  publishAt: "",
  files: [],
};

const messages = (value: unknown) => {
  const result = announcementSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe("announcementSchema", () => {
  it("menerima pengumuman untuk semua karyawan", () => {
    expect(announcementSchema.safeParse(base).success).toBe(true);
  });

  it("menolak judul dan isi yang terlalu pendek", () => {
    expect(messages({ ...base, title: "Hi", body: "Pendek" })).toEqual([
      "Isi judul minimal 3 karakter.",
      "Isi pengumuman minimal 10 karakter.",
    ]);
  });

  it("mewajibkan pilihan penerima sesuai jenisnya", () => {
    expect(messages({ ...base, audience: "departemen" })).toEqual([
      "Pilih minimal satu departemen.",
    ]);
    expect(messages({ ...base, audience: "role" })).toEqual(["Pilih minimal satu role."]);
    expect(messages({ ...base, audience: "lokasi" })).toEqual(["Pilih minimal satu lokasi kerja."]);
  });

  it("menolak role eksternal", () => {
    expect(
      announcementSchema.safeParse({ ...base, audience: "role", roles: ["cms"] }).success,
    ).toBe(false);
  });

  it("menolak jadwal lebih dari 90 hari", () => {
    const far = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 16);
    expect(messages({ ...base, publishAt: far })).toEqual([
      "Jadwal tayang paling lama 90 hari ke depan.",
    ]);
  });

  it("membatasi lampiran 5 berkas", () => {
    const file = { path: "u/a.pdf", name: "a.pdf", mime: "application/pdf", size: 10 };
    expect(messages({ ...base, files: Array.from({ length: 6 }, () => file) })).toEqual([
      "Lampiran paling banyak 5 berkas.",
    ]);
  });
});
