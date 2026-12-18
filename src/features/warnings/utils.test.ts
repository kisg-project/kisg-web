import { describe, expect, it } from "vitest";
import { nextWarningLevel, warningLevelRank } from "@/config/warnings";
import {
  evidenceLabel,
  fileSizeLabel,
  isActiveWarning,
  isExpiredWarning,
  isOpenWarning,
  warningMeta,
  warningStatusLabel,
  warningTitle,
} from "./utils";

const TODAY = "2027-03-10";
const issued = {
  status: "terbit" as const,
  validUntil: "2027-06-30",
  acknowledgedAt: "2027-01-02T03:00:00Z",
  refusedAt: null,
};

describe("tingkat surat peringatan", () => {
  it("naik satu tingkat dari SP aktif dan berhenti di SP3", () => {
    expect(nextWarningLevel(null)).toBe("sp1");
    expect(nextWarningLevel("sp1")).toBe("sp2");
    expect(nextWarningLevel("sp2")).toBe("sp3");
    expect(nextWarningLevel("sp3")).toBe("sp3");
  });

  it("mengurutkan tingkat", () => {
    expect(warningLevelRank("sp1")).toBeLessThan(warningLevelRank("sp2"));
    expect(warningLevelRank("sp2")).toBeLessThan(warningLevelRank("sp3"));
  });
});

describe("status surat peringatan", () => {
  it("membedakan surat dalam proses", () => {
    expect(isOpenWarning("draf")).toBe(true);
    expect(isOpenWarning("menunggu")).toBe(true);
    expect(isOpenWarning("ditolak")).toBe(true);
    expect(isOpenWarning("terbit")).toBe(false);
    expect(isOpenWarning("dibatalkan")).toBe(false);
  });

  it("aktif sampai hari terakhir masa berlaku", () => {
    expect(isActiveWarning(issued, TODAY)).toBe(true);
    expect(isActiveWarning({ ...issued, validUntil: TODAY }, TODAY)).toBe(true);
    expect(isActiveWarning({ ...issued, validUntil: "2027-03-09" }, TODAY)).toBe(false);
    expect(isExpiredWarning({ ...issued, validUntil: "2027-03-09" }, TODAY)).toBe(true);
    expect(isActiveWarning({ ...issued, status: "dicabut" }, TODAY)).toBe(false);
    expect(isExpiredWarning({ ...issued, status: "dicabut" }, TODAY)).toBe(false);
  });

  it("memberi label sesuai tanda terima dan masa berlaku", () => {
    expect(warningStatusLabel(issued, TODAY)).toBe("Aktif");
    expect(warningStatusLabel({ ...issued, acknowledgedAt: null }, TODAY)).toBe(
      "Menunggu tanda terima",
    );
    expect(
      warningStatusLabel(
        { ...issued, acknowledgedAt: null, refusedAt: "2027-01-03T03:00:00Z" },
        TODAY,
      ),
    ).toBe("Ditolak ditandatangani");
    expect(warningStatusLabel({ ...issued, validUntil: "2027-01-01" }, TODAY)).toBe("Berakhir");
    expect(warningStatusLabel({ ...issued, status: "ditolak", validUntil: null }, TODAY)).toBe(
      "Perlu perbaikan",
    );
    expect(warningStatusLabel({ ...issued, status: "dicabut" }, TODAY)).toBe("Dicabut");
  });
});

describe("teks surat peringatan", () => {
  it("menulis judul lengkap", () => {
    expect(warningTitle({ level: "sp2" })).toBe("Surat Peringatan Kedua");
  });

  it("memakai masa berlaku kalau sudah terbit dan tanggal kejadian kalau belum", () => {
    const base = { number: "SP-2027-0001", level: "sp1" as const, incidentOn: "2027-01-05" };
    expect(warningMeta({ ...base, issuedOn: null, validUntil: null })).toMatch(
      /^SP-2027-0001, SP1, kejadian /,
    );
    expect(warningMeta({ ...base, issuedOn: "2027-01-06", validUntil: "2027-07-05" })).toMatch(
      /^SP-2027-0001, SP1, berlaku .+ sampai .+$/,
    );
  });

  it("menulis ukuran dan nama bukti", () => {
    expect(fileSizeLabel(300)).toBe("1 KB");
    expect(fileSizeLabel(250 * 1024)).toBe("250 KB");
    expect(fileSizeLabel(1.5 * 1024 * 1024)).toBe("1,5 MB");
    expect(evidenceLabel("application/pdf", 0)).toBe("PDF bukti 1");
    expect(evidenceLabel("image/webp", 2)).toBe("Foto bukti 3");
  });
});
