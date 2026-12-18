import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";

export type ExportKind =
  "text" | "center" | "number" | "decimal" | "score" | "rupiah" | "percent" | "date" | "datetime";
export type ExportValue = string | number | null;

export interface ExportColumn {
  header: string;
  kind: ExportKind;
}

export interface ExportSheet {
  name: string;
  title: string;
  columns: readonly ExportColumn[];
  rows: readonly (readonly ExportValue[])[];
  totals?: readonly ExportValue[];
}

export interface ExportReport {
  fileName: string;
  title: string;
  period: string;
  generatedAt: string;
  sheets: readonly ExportSheet[];
}

export type ExportFormat = "xlsx" | "pdf";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const integer = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const score = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentFormat = new Intl.NumberFormat("id-ID", {
  style: "percent",
  maximumFractionDigits: 1,
});

export const EXCEL_NUMBER_FORMAT: Partial<Record<ExportKind, string>> = {
  number: "#,##0",
  decimal: "#,##0.0",
  score: "0.00",
  rupiah: '"Rp" #,##0',
  percent: "0.0%",
  date: "dd/mm/yyyy",
  datetime: "dd/mm/yyyy hh:mm",
};

export function alignmentOf(kind: ExportKind): "left" | "center" | "right" {
  if (
    kind === "number" ||
    kind === "decimal" ||
    kind === "score" ||
    kind === "rupiah" ||
    kind === "percent"
  ) {
    return "right";
  }
  if (kind === "text") return "left";
  return "center";
}

export function displayValue(kind: ExportKind, value: ExportValue): string {
  if (value === null || value === "") return "-";
  if (typeof value === "string") {
    if (kind === "date") return formatDateWIB(value);
    if (kind === "datetime") return formatDateTimeWIB(value);
    return value;
  }
  if (kind === "rupiah") return formatRupiah(value);
  if (kind === "percent") return percentFormat.format(value);
  if (kind === "decimal") return decimal.format(value);
  if (kind === "score") return score.format(value);
  return integer.format(value);
}

export function excelValue(kind: ExportKind, value: ExportValue): string | number | Date | null {
  if (value === null || value === "") return null;
  if (typeof value === "number") return value;
  if (kind === "date") {
    const [year = 1970, month = 1, day = 1] = value.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  if (kind === "datetime") {
    const time = Date.parse(value);
    return Number.isNaN(time) ? value : new Date(time + WIB_OFFSET_MS);
  }
  return value;
}

export function columnWidths(sheet: ExportSheet): number[] {
  return sheet.columns.map((column, index) => {
    const cells = [...sheet.rows, ...(sheet.totals ? [sheet.totals] : [])].map(
      (row) => displayValue(column.kind, row[index] ?? null).length,
    );
    return Math.min(50, Math.max(10, column.header.length, ...cells) + 2);
  });
}

export function landscape(report: ExportReport): boolean {
  return report.sheets.some((sheet) => sheet.columns.length > 6);
}

export function sheetName(name: string, used: Set<string>): string {
  const base =
    name
      .replace(/[\\/?*[\]:]/g, " ")
      .trim()
      .slice(0, 31) || "Data";
  let candidate = base;
  for (let index = 2; used.has(candidate.toLowerCase()); index += 1) {
    const suffix = ` ${String(index)}`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function exportFileName(report: ExportReport, format: ExportFormat): string {
  const slug =
    report.fileName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "laporan";
  return `${slug}.${format}`;
}
