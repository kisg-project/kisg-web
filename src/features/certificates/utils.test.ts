import { describe, expect, it } from "vitest";
import type { ComplianceRow } from "./types";
import { attentionCount, groupCompliance, parseMonths, validityLabel, worstStatus } from "./utils";

const row = (patch: Partial<ComplianceRow>): ComplianceRow => ({
  userId: "u1",
  fullName: "Budi",
  nip: "K001",
  typeId: "t1",
  typeName: "K3 Umum",
  documentId: null,
  expiresOn: null,
  status: "belum_ada",
  ...patch,
});

describe("groupCompliance", () => {
  it("mengelompokkan per karyawan dan mengurutkan yang paling mendesak dulu", () => {
    const grouped = groupCompliance([
      row({ typeId: "t1", typeName: "Ahli K3", status: "berlaku", documentId: "d1" }),
      row({ typeId: "t2", typeName: "Sertifikat agen", status: "habis", documentId: "d2" }),
      row({ typeId: "t3", typeName: "Bahasa", status: "belum_ada" }),
      row({ userId: "u2", fullName: "Sari", typeId: "t1", status: "segera_habis" }),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]?.items.map((item) => item.status)).toEqual(["belum_ada", "habis", "berlaku"]);
    expect(grouped[1]?.fullName).toBe("Sari");
  });

  it("mengembalikan daftar kosong tanpa data", () => {
    expect(groupCompliance([])).toEqual([]);
  });
});

describe("status karyawan", () => {
  const [employee] = groupCompliance([
    row({ typeId: "t1", status: "berlaku" }),
    row({ typeId: "t2", status: "segera_habis" }),
  ]);

  it("memilih status terburuk", () => {
    expect(employee && worstStatus(employee)).toBe("segera_habis");
  });

  it("menghitung sertifikat yang perlu tindakan", () => {
    expect(employee && attentionCount(employee)).toBe(1);
  });
});

describe("validityLabel", () => {
  it("menulis tahun kalau kelipatan 12 bulan", () => {
    expect(validityLabel(36)).toBe("Berlaku 3 tahun");
  });

  it("menulis bulan dan tanpa masa berlaku", () => {
    expect(validityLabel(18)).toBe("Berlaku 18 bulan");
    expect(validityLabel(null)).toBe("Tanpa masa berlaku");
  });
});

describe("parseMonths", () => {
  it("mengubah isian kosong menjadi null", () => {
    expect(parseMonths("  ")).toBeNull();
    expect(parseMonths("24")).toBe(24);
  });
});
