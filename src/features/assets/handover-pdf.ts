import {
  ASSET_CATEGORY_LABEL,
  ASSET_CONDITION_LABEL,
  type AssetCategory,
  type AssetCondition,
} from "@/config/assets";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB } from "@/lib/format";

const PAGE = { width: 210, height: 297, margin: 20 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
  soft: [231, 243, 240] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };

export interface HandoverRecord {
  number: string;
  assetCode: string;
  assetName: string;
  category: AssetCategory;
  brandModel: string | null;
  serialNumber: string | null;
  plateNumber: string | null;
  holderName: string;
  handedAt: string;
  handedByName: string | null;
  conditionOut: AssetCondition;
  noteOut: string | null;
  acknowledgedAt: string | null;
  returnedAt: string | null;
  receivedByName: string | null;
  conditionIn: AssetCondition | null;
  noteIn: string | null;
}

export function handoverFileName(number: string): string {
  return `berita-acara-${number.toLowerCase()}.pdf`;
}

export function handoverRows(record: HandoverRecord): [string, string][] {
  return [
    ["Aset", `${record.assetCode} ${record.assetName}`],
    ["Kategori", ASSET_CATEGORY_LABEL[record.category]],
    ...(record.brandModel ? [["Merek dan model", record.brandModel] as [string, string]] : []),
    ...(record.serialNumber ? [["Nomor seri", record.serialNumber] as [string, string]] : []),
    ...(record.plateNumber ? [["Nomor polisi", record.plateNumber] as [string, string]] : []),
    ["Diserahkan kepada", record.holderName],
    ["Waktu serah", formatDateTimeWIB(record.handedAt)],
    ["Kondisi saat serah", ASSET_CONDITION_LABEL[record.conditionOut]],
    [
      "Konfirmasi penerima",
      record.acknowledgedAt ? formatDateTimeWIB(record.acknowledgedAt) : "Belum dikonfirmasi",
    ],
    ...(record.returnedAt
      ? [
          ["Waktu kembali", formatDateTimeWIB(record.returnedAt)] as [string, string],
          [
            "Kondisi saat kembali",
            record.conditionIn ? ASSET_CONDITION_LABEL[record.conditionIn] : "-",
          ] as [string, string],
        ]
      : []),
  ];
}

export async function buildHandoverPdf(
  record: HandoverRecord,
  logo: string | null,
): Promise<ArrayBuffer> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  doc.setProperties({
    title: `Berita acara serah terima ${record.number}`,
    author: siteConfig.legalName,
  });
  if (logo) doc.addImage(logo, "PNG", PAGE.margin, 12, LOGO.width, LOGO.height);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.primary);
  doc.text(siteConfig.legalName, right, 16, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.muted);
  const address = doc.splitTextToSize(formatOfficeAddress(), 95) as string[];
  doc.text(address, right, 21, { align: "right" });
  let y = Math.max(12 + LOGO.height, 21 + address.length * 3.6) + 6;
  doc.setDrawColor(...COLOR.primary);
  doc.setLineWidth(0.6);
  doc.line(PAGE.margin, y, right, y);
  y += 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text("Berita acara serah terima aset", PAGE.margin, y);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${record.number}`, PAGE.margin, y);
  y += 10;

  const rows = handoverRows(record);
  const rowHeight = 9;
  doc.setFontSize(10);
  doc.setFillColor(...COLOR.soft);
  doc.roundedRect(PAGE.margin, y, width, rows.length * rowHeight + 4, 2, 2, "F");
  y += 2;
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR.muted);
    doc.text(label, PAGE.margin + 5, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR.text);
    doc.text(doc.splitTextToSize(value, width - 65) as string[], PAGE.margin + 60, y + 6);
    y += rowHeight;
  }
  y += 10;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(10);
  const write = (text: string) => {
    const lines = doc.splitTextToSize(text, width) as string[];
    doc.text(lines, PAGE.margin, y);
    y += lines.length * 5 + 4;
  };
  if (record.noteOut) write(`Catatan serah: ${record.noteOut}`);
  if (record.noteIn) write(`Catatan kembali: ${record.noteIn}`);
  write(
    "Penerima bertanggung jawab menjaga aset ini dan mengembalikannya dalam kondisi baik saat diminta atau saat hubungan kerja berakhir.",
  );
  y += 12;

  const column = width / 2;
  const signers: [string, string][] = [
    ["Yang menyerahkan", record.handedByName ?? siteConfig.legalName],
    ["Yang menerima", record.holderName],
  ];
  signers.forEach(([role, name], index) => {
    const x = PAGE.margin + index * column;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR.muted);
    doc.text(role, x, y);
    doc.setDrawColor(...COLOR.muted);
    doc.setLineWidth(0.2);
    doc.line(x, y + 24, x + column - 12, y + 24);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR.text);
    doc.text(name, x, y + 30);
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.muted);
  doc.text(siteConfig.legalName, PAGE.margin, PAGE.height - 12);
  doc.text("Halaman 1 dari 1", right, PAGE.height - 12, { align: "right" });
  return doc.output("arraybuffer");
}
