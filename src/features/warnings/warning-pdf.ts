import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { WARNING_LEVEL_LABEL } from "@/config/warnings";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { WarningLetter, WarningStamp } from "./types";
import { warningTitle } from "./utils";

const PAGE = { width: 210, height: 297, margin: 20, top: 38, bottom: 22 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };

async function logoDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch(siteConfig.logo.src)).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(typeof reader.result === "string" ? reader.result : null);
      };
      reader.onerror = () => {
        resolve(null);
      };
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function warningFileName(number: string): string {
  return `surat-peringatan-${number.toLowerCase()}.pdf`;
}

function roleLabel(stamp: WarningStamp): string {
  return isAppRole(stamp.signerRole) ? ROLE_LABELS[stamp.signerRole] : stamp.signerRole;
}

export function warningClosing(letter: Pick<WarningLetter, "level">): string {
  return letter.level === "sp3"
    ? "Ini adalah peringatan terakhir. Pelanggaran berikutnya selama masa berlaku dapat menjadi dasar pemutusan hubungan kerja sesuai peraturan perusahaan dan peraturan perundang-undangan."
    : "Pelanggaran berikutnya selama masa berlaku dapat dikenai surat peringatan tingkat berikutnya sesuai peraturan perusahaan.";
}

export async function downloadWarningPdf(letter: WarningLetter, verifyBase: string) {
  const company = letter.companyStamp;
  const employee = letter.employeeStamp;
  const [{ jsPDF }, QRCode, logo] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    logoDataUrl(),
  ]);
  const qrOf = (stamp: WarningStamp | null) =>
    stamp
      ? QRCode.toDataURL(`${verifyBase}/verifikasi/${stamp.verifyCode}`, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 300,
        })
      : Promise.resolve(null);
  const [companyQr, employeeQr] = await Promise.all([qrOf(company), qrOf(employee)]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  const title = `${warningTitle(letter)} (${WARNING_LEVEL_LABEL[letter.level]})`;
  const generated = formatDateTimeWIB(new Date());
  doc.setProperties({ title: `${title} ${letter.number}`, author: siteConfig.legalName });

  const header = () => {
    if (logo) doc.addImage(logo, "PNG", PAGE.margin, 10, LOGO.width, LOGO.height);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.primary);
    doc.text(siteConfig.legalName, right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(formatOfficeAddress(), right, 19, { align: "right", maxWidth: 120 });
    doc.setDrawColor(...COLOR.primary);
    doc.setLineWidth(0.5);
    doc.line(PAGE.margin, 30, right, 30);
  };
  let y = PAGE.top;
  const ensure = (height: number) => {
    if (y + height <= PAGE.height - PAGE.bottom) return;
    doc.addPage();
    header();
    y = PAGE.top;
  };
  const paragraph = (text: string, gap = 3) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.text);
    for (const line of doc.splitTextToSize(text, width) as string[]) {
      ensure(5);
      doc.text(line, PAGE.margin, y);
      y += 4.5;
    }
    y += gap;
  };
  const heading = (text: string) => {
    ensure(12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.text);
    doc.text(text, PAGE.margin, y);
    y += 5;
  };
  const row = (label: string, value: string) => {
    const lines = doc.splitTextToSize(value, width - 40) as string[];
    ensure(lines.length * 4.5 + 1);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(label, PAGE.margin, y);
    doc.setTextColor(...COLOR.text);
    doc.text(lines, PAGE.margin + 40, y);
    y += lines.length * 4.5 + 1;
  };

  header();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text(title, PAGE.width / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${letter.number}`, PAGE.width / 2, y, { align: "center" });
  y += 5;
  if (!company) {
    doc.setTextColor(...COLOR.primary);
    doc.text("Draf, belum disetujui", PAGE.width / 2, y, { align: "center" });
    y += 5;
  }
  if (letter.status === "dicabut") {
    doc.setTextColor(...COLOR.primary);
    doc.text(
      `Dicabut ${letter.revokedAt ? formatDateWIB(letter.revokedAt) : ""}`.trim(),
      PAGE.width / 2,
      y,
      { align: "center" },
    );
    y += 5;
  }
  y += 5;

  paragraph("Surat peringatan ini diberikan kepada:", 2);
  row("Nama", letter.fullName);
  if (letter.nip) row("NIP", letter.nip);
  if (letter.position) row("Jabatan", letter.position);
  y += 4;

  heading("Pelanggaran");
  paragraph(letter.violation);
  row("Tanggal kejadian", formatDateWIB(letter.incidentOn));
  y += 3;
  heading("Kronologi");
  paragraph(letter.chronology, 5);

  paragraph(
    letter.issuedOn && letter.validUntil
      ? `Surat peringatan ini berlaku ${String(letter.validMonths)} bulan, mulai ${formatDateWIB(letter.issuedOn)} sampai ${formatDateWIB(letter.validUntil)}. ${warningClosing(letter)}`
      : `Surat peringatan ini berlaku ${String(letter.validMonths)} bulan sejak diterbitkan. ${warningClosing(letter)}`,
    6,
  );

  if (letter.employeeResponse) {
    heading("Tanggapan karyawan");
    paragraph(letter.employeeResponse, 5);
  }

  ensure(56);
  const columns = [PAGE.margin, PAGE.margin + width / 2 + 5];
  const city = siteConfig.address.city.replace(/^Kota |^Kabupaten /, "");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR.text);
  doc.text(
    `${city}, ${formatDateWIB(company ? company.signedAt : letter.incidentOn)}`,
    columns[0] ?? PAGE.margin,
    y,
  );
  y += 5;
  const block = (
    x: number,
    caption: string,
    stamp: WarningStamp | null,
    qr: string | null,
    fallbackName: string,
    fallbackRole: string,
    pendingText: string,
  ) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.text);
    doc.text(caption, x, y);
    if (qr) doc.addImage(qr, "PNG", x, y + 3, 22, 22);
    doc.setFont("helvetica", "bold");
    doc.text(stamp?.signerName ?? fallbackName, x, y + 31);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(stamp ? roleLabel(stamp) : fallbackRole, x, y + 36);
    doc.setFontSize(7.5);
    doc.text(
      doc.splitTextToSize(
        stamp ? `Ditandatangani digital ${formatDateTimeWIB(stamp.signedAt)}.` : pendingText,
        width / 2 - 8,
      ) as string[],
      x,
      y + 41,
    );
  };
  block(
    columns[0] ?? PAGE.margin,
    siteConfig.legalName,
    company,
    companyQr,
    "Direktur Utama",
    "Direktur Utama",
    "Belum disetujui.",
  );
  block(
    columns[1] ?? PAGE.margin,
    "Diterima oleh",
    employee,
    employeeQr,
    letter.fullName,
    "Karyawan",
    letter.refusedAt
      ? `Karyawan menolak menandatangani, dicatat HR ${formatDateTimeWIB(letter.refusedAt)}.`
      : "Belum ditandatangani.",
  );
  y += 50;
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.muted);
  ensure(6);
  doc.text("Pindai QR untuk cek keaslian tanda tangan.", PAGE.margin, y);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.muted);
    doc.text(`${siteConfig.legalName}, dibuat ${generated}`, PAGE.margin, PAGE.height - 10);
    doc.text(`Halaman ${String(page)} dari ${String(pages)}`, right, PAGE.height - 10, {
      align: "right",
    });
  }
  doc.save(warningFileName(letter.number));
}
