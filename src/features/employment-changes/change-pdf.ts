import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { EmploymentChange } from "./types";
import { changeRows, changeTitle } from "./utils";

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

export function changeFileName(number: string): string {
  return `surat-keputusan-${number.toLowerCase()}.pdf`;
}

export async function downloadChangePdf(change: EmploymentChange, verifyBase: string) {
  const stamp = change.companyStamp;
  const [{ jsPDF }, QRCode, logo] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    logoDataUrl(),
  ]);
  const qr = stamp
    ? await QRCode.toDataURL(`${verifyBase}/verifikasi/${stamp.verifyCode}`, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 300,
      })
    : null;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  const title = changeTitle(change);
  const generated = formatDateTimeWIB(new Date());
  doc.setProperties({ title: `${title} ${change.number}`, author: siteConfig.legalName });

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

  header();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text(title, PAGE.width / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${change.number}`, PAGE.width / 2, y, { align: "center" });
  y += 5;
  if (!stamp) {
    doc.setTextColor(...COLOR.primary);
    doc.text("Draf, belum disetujui", PAGE.width / 2, y, { align: "center" });
    y += 5;
  }
  y += 5;

  paragraph(
    `Direksi ${siteConfig.legalName} memutuskan perubahan berikut untuk ${change.fullName}${change.nip ? `, NIP ${change.nip}` : ""}, berlaku mulai ${formatDateWIB(change.effectiveOn)}.`,
    5,
  );

  const rows = changeRows(change);
  const columns = { label: PAGE.margin + 3, from: PAGE.margin + 48, to: PAGE.margin + 110 };
  ensure(rows.length * 7 + 12);
  doc.setFillColor(231, 242, 239);
  doc.rect(PAGE.margin, y - 5, width, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...COLOR.text);
  doc.text("Perubahan", columns.label, y);
  doc.text("Semula", columns.from, y);
  doc.text("Menjadi", columns.to, y);
  y += 7;
  doc.setDrawColor(...COLOR.muted);
  doc.setLineWidth(0.2);
  for (const row of rows) {
    const from = doc.splitTextToSize(row.from, 58) as string[];
    const to = doc.splitTextToSize(row.to, 58) as string[];
    const height = Math.max(from.length, to.length) * 4.5 + 2.5;
    ensure(height + 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(row.label, columns.label, y);
    doc.setTextColor(...COLOR.text);
    doc.text(from, columns.from, y);
    doc.setFont("helvetica", "bold");
    doc.text(to, columns.to, y);
    y += height;
    doc.line(PAGE.margin, y - 3.5, right, y - 3.5);
  }
  y += 4;

  ensure(14);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.text);
  doc.text("Pertimbangan", PAGE.margin, y);
  y += 5;
  paragraph(change.reason, 5);
  paragraph(
    "Hal lain yang tidak diatur dalam surat keputusan ini tetap mengikuti perjanjian kerja dan peraturan perusahaan yang berlaku.",
    6,
  );

  ensure(50);
  const signer = stamp?.signerName ?? "Direktur Utama";
  const role = stamp
    ? isAppRole(stamp.signerRole)
      ? ROLE_LABELS[stamp.signerRole]
      : stamp.signerRole
    : "Direktur Utama";
  const x = PAGE.margin + width / 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR.text);
  doc.text(
    `${siteConfig.address.city.replace(/^Kota |^Kabupaten /, "")}, ${formatDateWIB(stamp ? stamp.signedAt : change.effectiveOn)}`,
    x,
    y,
  );
  doc.text(siteConfig.legalName, x, y + 5);
  if (qr) doc.addImage(qr, "PNG", x, y + 8, 22, 22);
  doc.setFont("helvetica", "bold");
  doc.text(signer, x, y + 36);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.muted);
  doc.text(role, x, y + 41);
  doc.setFontSize(7.5);
  doc.text(
    doc.splitTextToSize(
      stamp
        ? `Disetujui digital ${formatDateTimeWIB(stamp.signedAt)}. Pindai QR untuk cek keaslian.`
        : "Belum disetujui.",
      width / 2,
    ) as string[],
    x,
    y + 46,
  );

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
  doc.save(changeFileName(change.number));
}
