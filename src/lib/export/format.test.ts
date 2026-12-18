import { describe, expect, it } from "vitest";
import {
  alignmentOf,
  columnWidths,
  displayValue,
  excelValue,
  exportFileName,
  landscape,
  sheetName,
  type ExportReport,
  type ExportSheet,
} from "./format";

const sheet: ExportSheet = {
  name: "Lead",
  title: "Daftar lead",
  columns: [
    { header: "Nama", kind: "text" },
    { header: "Masuk", kind: "datetime" },
    { header: "Nilai", kind: "rupiah" },
  ],
  rows: [
    ["Budi Santoso dari Tambun Selatan", "2026-12-16T03:15:00Z", 600_000_000],
    ["Sari", null, 0],
  ],
  totals: ["Total", null, 600_000_000],
};

function report(columns: number): ExportReport {
  return {
    fileName: "Laporan CRM Desember 2026",
    title: "Laporan CRM",
    period: "Desember 2026",
    generatedAt: "2026-12-16T03:00:00Z",
    sheets: [
      {
        ...sheet,
        columns: Array.from({ length: columns }, (_, index) => ({
          header: `Kolom ${String(index)}`,
          kind: "text" as const,
        })),
      },
    ],
  };
}

describe("alignmentOf", () => {
  it("teks kiri, angka kanan, tanggal dan status tengah", () => {
    expect(alignmentOf("text")).toBe("left");
    expect(alignmentOf("number")).toBe("right");
    expect(alignmentOf("decimal")).toBe("right");
    expect(alignmentOf("rupiah")).toBe("right");
    expect(alignmentOf("percent")).toBe("right");
    expect(alignmentOf("date")).toBe("center");
    expect(alignmentOf("datetime")).toBe("center");
    expect(alignmentOf("center")).toBe("center");
  });
});

describe("displayValue", () => {
  it("memformat sesuai jenis kolom", () => {
    expect(displayValue("rupiah", 600_000_000)).toBe("Rp 600.000.000");
    expect(displayValue("number", 1234)).toBe("1.234");
    expect(displayValue("percent", 0.125)).toBe("12,5%");
    expect(displayValue("decimal", 2.25)).toBe("2,3");
    expect(displayValue("decimal", 3)).toBe("3,0");
    expect(displayValue("score", 4.2)).toBe("4,20");
    expect(alignmentOf("score")).toBe("right");
    expect(displayValue("date", "2026-12-01")).toBe(displayValue("date", "2026-12-01T00:00:00Z"));
    expect(displayValue("datetime", "2026-12-16T03:15:00Z")).toContain("10.15 WIB");
    expect(displayValue("text", "Baru")).toBe("Baru");
  });

  it("kosong menjadi tanda strip", () => {
    expect(displayValue("text", null)).toBe("-");
    expect(displayValue("rupiah", "")).toBe("-");
  });
});

describe("excelValue", () => {
  it("angka tetap angka, tanggal menjadi tanggal Excel di WIB", () => {
    expect(excelValue("rupiah", 5)).toBe(5);
    expect(excelValue("date", "2026-12-01")).toEqual(new Date(Date.UTC(2026, 11, 1)));
    expect(excelValue("datetime", "2026-12-16T03:15:00Z")).toEqual(
      new Date(Date.UTC(2026, 11, 16, 10, 15)),
    );
    expect(excelValue("datetime", "bukan tanggal")).toBe("bukan tanggal");
    expect(excelValue("text", "Baru")).toBe("Baru");
    expect(excelValue("text", null)).toBeNull();
  });
});

describe("columnWidths", () => {
  it("mengikuti isi terpanjang dengan batas bawah dan atas", () => {
    const [name, time, value] = columnWidths(sheet);
    expect(name).toBe("Budi Santoso dari Tambun Selatan".length + 2);
    expect(time).toBeGreaterThanOrEqual(12);
    expect(value).toBe("Rp 600.000.000".length + 2);
    const wide = columnWidths({
      ...sheet,
      rows: [["x".repeat(90), null, null]],
      totals: undefined,
    });
    expect(wide[0]).toBe(50);
  });
});

describe("landscape", () => {
  it("mendatar kalau kolom lebih dari enam", () => {
    expect(landscape(report(6))).toBe(false);
    expect(landscape(report(7))).toBe(true);
  });
});

describe("sheetName", () => {
  it("membuang karakter terlarang, memotong 31 karakter, dan tidak kembar", () => {
    const used = new Set<string>();
    expect(sheetName("Sumber / kanal: [iklan]", used)).toBe("Sumber   kanal   iklan");
    expect(sheetName("Sumber / kanal: [iklan]", used)).toBe("Sumber   kanal   iklan 2");
    expect(sheetName("x".repeat(40), used)).toHaveLength(31);
    expect(sheetName("***", used)).toBe("Data");
  });
});

describe("exportFileName", () => {
  it("nama file huruf kecil bertanda hubung", () => {
    expect(exportFileName(report(1), "xlsx")).toBe("laporan-crm-desember-2026.xlsx");
    expect(exportFileName({ ...report(1), fileName: "***" }, "pdf")).toBe("laporan.pdf");
  });
});
