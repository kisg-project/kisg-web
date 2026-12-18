import { describe, expect, it } from "vitest";
import {
  fillLetter,
  letterFileName,
  letterGroup,
  letterValues,
  unknownLetterPlaceholders,
} from "./utils";

const values = letterValues({
  fullName: "Rina Lestari",
  nip: "KIS-0007",
  position: "Staf HR",
  department: "HR dan GA",
  employmentStatus: "tetap",
  joinedOn: "2024-03-01",
  endsOn: null,
  monthlyPay: 6500000,
  purpose: "Pengajuan KPR",
  destination: null,
  taskStartsOn: null,
  taskEndsOn: null,
  company: "PT Kreatif Inovatif Sejahtera Group",
});

describe("unknownLetterPlaceholders", () => {
  it("mengembalikan isian yang tidak dikenal tanpa duplikat", () => {
    expect(unknownLetterPlaceholders("{nama} {alamat} {alamat} {gaji} {kota}")).toEqual([
      "alamat",
      "kota",
    ]);
  });

  it("kosong untuk template yang valid", () => {
    expect(unknownLetterPlaceholders("{nama} bekerja di {perusahaan} sejak {mulai}.")).toEqual([]);
  });
});

describe("letterValues dan fillLetter", () => {
  it("mengisi semua isian dari data karyawan", () => {
    const text = fillLetter(
      "{nama} ({nip}), {jabatan} di {departemen}, status {status}, gaji {gaji}, untuk {keperluan}.",
      values,
    );
    expect(text).toContain("Rina Lestari (KIS-0007), Staf HR di HR dan GA");
    expect(text).toContain("status Tetap");
    expect(text).toMatch(/gaji Rp\s?6\.500\.000/);
    expect(text).toContain("untuk Pengajuan KPR.");
    expect(text).not.toMatch(/\{[a-z_]+\}/);
  });

  it("memakai tanda strip untuk data kosong dan membiarkan isian asing", () => {
    expect(fillLetter("{berakhir} {tujuan} {tugas_mulai} {asing}", values)).toBe("- - - {asing}");
  });

  it("menampilkan tanggal dalam format Indonesia", () => {
    expect(values.mulai).toMatch(/2024/);
    expect(values.mulai).not.toBe("2024-03-01");
  });
});

describe("letterGroup", () => {
  it("mengelompokkan status", () => {
    expect(letterGroup("diajukan")).toBe("periksa");
    expect(letterGroup("dikembalikan")).toBe("periksa");
    expect(letterGroup("menunggu")).toBe("proses");
    expect(letterGroup("terbit")).toBe("terbit");
    expect(letterGroup("ditolak")).toBe("lainnya");
    expect(letterGroup("dibatalkan")).toBe("lainnya");
  });
});

describe("letterFileName", () => {
  it("memakai nomor surat huruf kecil", () => {
    expect(letterFileName("SRT-2026-0001")).toBe("surat-srt-2026-0001.pdf");
  });
});
