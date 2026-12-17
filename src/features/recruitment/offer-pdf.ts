import { EMPLOYMENT_STATUS_LABEL, type EmploymentStatus } from "@/config/hr";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateWIB, formatRupiah } from "@/lib/format";

const PAGE = { width: 210, height: 297, margin: 20 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
  soft: [231, 243, 240] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };

export interface OfferLetter {
  number: string;
  candidateName: string;
  positionTitle: string;
  department: string | null;
  employmentStatus: EmploymentStatus;
  startOn: string;
  endsOn: string | null;
  monthlySalary: number;
  validUntil: string;
  notes: string | null;
  issuedAt: string;
}

export function offerLetterFileName(number: string): string {
  return `offering-letter-${number.toLowerCase()}.pdf`;
}

export function offerLetterRows(offer: OfferLetter): [string, string][] {
  return [
    ["Jabatan", offer.positionTitle],
    ...(offer.department ? [["Departemen", offer.department] as [string, string]] : []),
    ["Status kerja", EMPLOYMENT_STATUS_LABEL[offer.employmentStatus]],
    ["Mulai kerja", formatDateWIB(offer.startOn)],
    ...(offer.endsOn ? [["Berakhir", formatDateWIB(offer.endsOn)] as [string, string]] : []),
    ["Gaji pokok per bulan", formatRupiah(offer.monthlySalary)],
  ];
}

export async function buildOfferLetter(
  offer: OfferLetter,
  logo: string | null,
): Promise<ArrayBuffer> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  doc.setProperties({
    title: `Surat penawaran kerja ${offer.number}`,
    author: siteConfig.legalName,
  });

  let y = 16;
  if (logo) {
    doc.addImage(logo, "PNG", PAGE.margin, 12, LOGO.width, LOGO.height);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.primary);
  doc.text(siteConfig.legalName, right, 16, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.muted);
  const address = doc.splitTextToSize(formatOfficeAddress(), 95) as string[];
  doc.text(address, right, 21, { align: "right" });
  y = Math.max(12 + LOGO.height, 21 + address.length * 3.6) + 6;
  doc.setDrawColor(...COLOR.primary);
  doc.setLineWidth(0.6);
  doc.line(PAGE.margin, y, right, y);
  y += 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text("Surat penawaran kerja", PAGE.margin, y);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${offer.number}`, PAGE.margin, y);
  doc.text(formatDateWIB(offer.issuedAt), right, y, { align: "right" });
  y += 12;

  doc.setTextColor(...COLOR.text);
  doc.setFontSize(11);
  const write = (text: string, gap = 5) => {
    const lines = doc.splitTextToSize(text, width) as string[];
    doc.text(lines, PAGE.margin, y);
    y += lines.length * 5.4 + gap;
  };
  write(`Kepada ${offer.candidateName},`, 3);
  write(
    `Berdasarkan hasil seleksi, ${siteConfig.legalName} menawarkan posisi berikut kepada Anda.`,
  );

  const rows = offerLetterRows(offer);
  const rowHeight = 9;
  doc.setFillColor(...COLOR.soft);
  doc.roundedRect(PAGE.margin, y, width, rows.length * rowHeight + 4, 2, 2, "F");
  y += 2;
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLOR.muted);
    doc.text(label, PAGE.margin + 5, y + 6);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR.text);
    doc.text(value, PAGE.margin + 60, y + 6);
    y += rowHeight;
  }
  y += 10;
  doc.setFont("helvetica", "normal");
  if (offer.notes) write(offer.notes);
  write(
    "Rincian tunjangan, potongan, dan ketentuan kerja lain dituangkan dalam kontrak kerja yang ditandatangani di hari pertama.",
  );
  write(
    `Mohon konfirmasi penerimaan penawaran ini paling lambat ${formatDateWIB(offer.validUntil)} dengan membalas email ini. Setelah tanggal itu penawaran tidak berlaku.`,
  );
  y += 6;
  write("Hormat kami,", 14);
  doc.setFont("helvetica", "bold");
  write(siteConfig.legalName, 0);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.muted);
  doc.text(siteConfig.legalName, PAGE.margin, PAGE.height - 12);
  doc.text("Halaman 1 dari 1", right, PAGE.height - 12, { align: "right" });
  return doc.output("arraybuffer");
}
