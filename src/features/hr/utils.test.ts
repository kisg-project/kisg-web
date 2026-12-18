import { describe, expect, it } from "vitest";
import { documentLabel, expiryState } from "./utils";

describe("documentLabel", () => {
  it("memakai label jenis, kecuali jenis lainnya yang punya nama", () => {
    expect(documentLabel({ kind: "ktp", note: "Fotokopi" })).toBe("KTP");
    expect(documentLabel({ kind: "lainnya", note: "Surat referensi" })).toBe("Surat referensi");
    expect(documentLabel({ kind: "lainnya", note: null })).toBe("Dokumen lain");
  });

  it("memakai nama jenis sertifikat kalau ada", () => {
    expect(
      documentLabel({ kind: "sertifikat", note: null, certificateTypeName: "Sertifikat K3 Umum" }),
    ).toBe("Sertifikat K3 Umum");
    expect(documentLabel({ kind: "sertifikat", note: null, certificateTypeName: null })).toBe(
      "Sertifikat",
    );
  });
});

describe("expiryState", () => {
  it("tanpa tanggal berlaku tidak punya status", () => {
    expect(expiryState(null, "2026-12-17")).toBeNull();
  });

  it("lewat, segera dalam 30 hari, dan aman", () => {
    expect(expiryState("2026-12-16", "2026-12-17")).toBe("lewat");
    expect(expiryState("2026-12-17", "2026-12-17")).toBe("segera");
    expect(expiryState("2027-01-16", "2026-12-17")).toBe("segera");
    expect(expiryState("2027-01-17", "2026-12-17")).toBe("aman");
  });
});
