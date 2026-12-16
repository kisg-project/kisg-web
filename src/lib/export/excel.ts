import type { PaperSize } from "exceljs";
import { siteConfig } from "@/config/site";
import { formatDateTimeWIB } from "@/lib/format";
import {
  alignmentOf,
  columnWidths,
  EXCEL_NUMBER_FORMAT,
  excelValue,
  sheetName,
  type ExportReport,
} from "./format";

const HEADER_FILL = "FF0F6D5F";
// eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- exceljs mendeklarasikan PaperSize sebagai const enum yang tidak bisa diimpor saat runtime, 9 adalah kode kertas A4
const A4 = 9 as PaperSize;
const TOTAL_FILL = "FFE7EFED";
const HEADER_ROW = 5;

export async function buildExcel(report: ExportReport): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = siteConfig.legalName;
  workbook.created = new Date(report.generatedAt);
  const used = new Set<string>();
  for (const sheet of report.sheets) {
    const count = sheet.columns.length;
    const worksheet = workbook.addWorksheet(sheetName(sheet.name, used), {
      views: [{ state: "frozen", ySplit: HEADER_ROW }],
      pageSetup: {
        paperSize: A4,
        orientation: count > 6 ? "landscape" : "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: `${String(HEADER_ROW)}:${String(HEADER_ROW)}`,
      },
    });
    const title = worksheet.getCell(1, 1);
    title.value = `${report.title}: ${sheet.title}`;
    title.font = { bold: true, size: 14 };
    worksheet.getCell(2, 1).value = `Periode: ${report.period}`;
    worksheet.getCell(3, 1).value =
      `Dibuat ${formatDateTimeWIB(report.generatedAt)}, ${siteConfig.legalName}`;
    worksheet.getCell(2, 1).font = { color: { argb: "FF57605E" } };
    worksheet.getCell(3, 1).font = { color: { argb: "FF57605E" } };
    if (count > 1) {
      worksheet.mergeCells(1, 1, 1, count);
      worksheet.mergeCells(2, 1, 2, count);
      worksheet.mergeCells(3, 1, 3, count);
    }

    const header = worksheet.getRow(HEADER_ROW);
    sheet.columns.forEach((column, index) => {
      const cell = header.getCell(index + 1);
      cell.value = column.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
      cell.alignment = { horizontal: alignmentOf(column.kind), vertical: "middle", wrapText: true };
    });
    header.height = 20;

    const writeRow = (rowNumber: number, values: readonly (string | number | null)[]) => {
      const row = worksheet.getRow(rowNumber);
      sheet.columns.forEach((column, index) => {
        const cell = row.getCell(index + 1);
        cell.value = excelValue(column.kind, values[index] ?? null);
        const format = EXCEL_NUMBER_FORMAT[column.kind];
        if (format && cell.value !== null && typeof cell.value !== "string") cell.numFmt = format;
        cell.alignment = { horizontal: alignmentOf(column.kind), vertical: "top" };
      });
      return row;
    };

    sheet.rows.forEach((values, index) => {
      writeRow(HEADER_ROW + 1 + index, values);
    });
    if (sheet.totals) {
      const row = writeRow(HEADER_ROW + 1 + sheet.rows.length, sheet.totals);
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TOTAL_FILL } };
      });
    }
    worksheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW + Math.max(sheet.rows.length, 1), column: count },
    };
    columnWidths(sheet).forEach((width, index) => {
      worksheet.getColumn(index + 1).width = width;
    });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
