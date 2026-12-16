import { siteConfig } from "@/config/site";
import { formatDateTimeWIB } from "@/lib/format";
import { alignmentOf, displayValue, landscape, type ExportReport } from "./format";

type Rgb = [number, number, number];
const COLOR = {
  primary: [15, 109, 95] as Rgb,
  gold: [215, 174, 95] as Rgb,
  text: [45, 53, 51] as Rgb,
  muted: [87, 96, 94] as Rgb,
  stripe: [241, 249, 247] as Rgb,
  line: [212, 219, 217] as Rgb,
  total: [231, 239, 237] as Rgb,
};
const MARGIN = 15;
const LOGO_RATIO = 572 / 966;

async function logoDataUrl(): Promise<string> {
  const response = await fetch(siteConfig.logo.src);
  if (!response.ok) throw new Error("Logo gagal dimuat.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Logo gagal dibaca."));
    };
    reader.onerror = () => {
      reject(new Error("Logo gagal dimuat."));
    };
    reader.readAsDataURL(blob);
  });
}

export async function buildPdf(report: ExportReport): Promise<Blob> {
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    logoDataUrl(),
  ]);
  const doc = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: landscape(report) ? "landscape" : "portrait",
    compress: false,
  });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const right = width - MARGIN;
  const generated = formatDateTimeWIB(report.generatedAt);
  let cursorY = 52;

  doc.addImage(logo, "PNG", MARGIN, 10, 32, 32 * LOGO_RATIO);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...COLOR.text);
  doc.text(siteConfig.legalName, right, 15, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.muted);
  doc.text(siteConfig.domain, right, 20, { align: "right" });
  doc.setDrawColor(...COLOR.gold);
  doc.setLineWidth(0.8);
  doc.line(MARGIN, 33, right, 33);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...COLOR.text);
  doc.text(report.title, MARGIN, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Periode: ${report.period}`, MARGIN, 48);

  report.sheets.forEach((sheet, sheetIndex) => {
    if (cursorY > height - 45) {
      doc.addPage();
      cursorY = 30;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLOR.primary);
    doc.text(sheet.title, MARGIN, cursorY + 6);
    const columnStyles = Object.fromEntries(
      sheet.columns.map((column, index) => [index, { halign: alignmentOf(column.kind) }]),
    );
    autoTable(doc, {
      startY: cursorY + 9,
      margin: { top: 30, bottom: 20, left: MARGIN, right: MARGIN },
      theme: "grid",
      showHead: "everyPage",
      rowPageBreak: "avoid",
      styles: {
        fontSize: sheet.columns.length > 8 ? 7 : 8,
        cellPadding: 1.6,
        textColor: COLOR.text,
        lineColor: COLOR.line,
        lineWidth: 0.1,
        overflow: "linebreak",
      },
      headStyles: { fillColor: COLOR.primary, textColor: [255, 255, 255], fontStyle: "bold" },
      footStyles: { fillColor: COLOR.total, textColor: COLOR.text, fontStyle: "bold" },
      alternateRowStyles: { fillColor: COLOR.stripe },
      columnStyles,
      head: [sheet.columns.map((column) => column.header)],
      body:
        sheet.rows.length > 0
          ? sheet.rows.map((row) =>
              sheet.columns.map((column, index) => displayValue(column.kind, row[index] ?? null)),
            )
          : [[{ content: "Tidak ada data.", colSpan: sheet.columns.length }]],
      foot: sheet.totals
        ? [
            sheet.columns.map((column, index) =>
              index === 0 && typeof sheet.totals?.[0] === "string"
                ? sheet.totals[0]
                : displayValue(column.kind, sheet.totals?.[index] ?? null),
            ),
          ]
        : undefined,
      showFoot: "lastPage",
      didDrawPage: (hook) => {
        cursorY = hook.cursor?.y ?? cursorY;
      },
    });
    cursorY += sheetIndex < report.sheets.length - 1 ? 4 : 0;
  });

  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      doc.addImage(logo, "PNG", MARGIN, 8, 20, 20 * LOGO_RATIO);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...COLOR.text);
      doc.text(report.title, right, 13, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...COLOR.muted);
      doc.text(`Periode: ${report.period}`, right, 18, { align: "right" });
      doc.setDrawColor(...COLOR.gold);
      doc.setLineWidth(0.5);
      doc.line(MARGIN, 23, right, 23);
    }
    doc.setDrawColor(...COLOR.line);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, height - 14, right, height - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(`${siteConfig.legalName}  |  Dibuat ${generated}`, MARGIN, height - 9);
    doc.text(`Halaman ${String(page)} dari ${String(total)}`, right, height - 9, {
      align: "right",
    });
  }
  return doc.output("blob");
}
