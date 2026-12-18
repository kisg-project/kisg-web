import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { Letter } from "./types";
import { letterFileName } from "./utils";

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

export async function downloadLetterPdf(letter: Letter, verifyBase: string) {
  const stamp = letter.stamp;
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
  const generated = formatDateTimeWIB(new Date());
  doc.setProperties({ title: `${letter.typeName} ${letter.number}`, author: siteConfig.legalName });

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

  header();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text(letter.typeName.toUpperCase(), PAGE.width / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${letter.number}`, PAGE.width / 2, y, { align: "center" });
  y += 5;
  if (!stamp) {
    doc.setTextColor(...COLOR.primary);
    doc.text("Draf, belum disetujui", PAGE.width / 2, y, { align: "center" });
    y += 5;
  }
  y += 5;

  doc.setFontSize(10);
  doc.setTextColor(...COLOR.text);
  for (const block of (letter.body ?? "").split("\n")) {
    if (block.trim() === "") {
      y += 3;
      continue;
    }
    for (const line of doc.splitTextToSize(block, width) as string[]) {
      ensure(5.5);
      doc.text(line, PAGE.margin, y);
      y += 5;
    }
  }
  y += 8;

  ensure(56);
  const city = siteConfig.address.city.replace(/^Kota |^Kabupaten /, "");
  const x = PAGE.margin + width / 2 + 5;
  doc.text(`${city}, ${formatDateWIB(letter.issuedOn ?? new Date().toISOString())}`, x, y);
  y += 5;
  doc.text(siteConfig.legalName, x, y, { maxWidth: width / 2 - 5 });
  if (qr) doc.addImage(qr, "PNG", x, y + 4, 22, 22);
  doc.setFont("helvetica", "bold");
  doc.text(stamp?.signerName ?? "Direktur Utama", x, y + 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.muted);
  doc.text(
    stamp
      ? isAppRole(stamp.signerRole)
        ? ROLE_LABELS[stamp.signerRole]
        : stamp.signerRole
      : "Direktur Utama",
    x,
    y + 37,
  );
  doc.setFontSize(7.5);
  doc.text(
    stamp ? `Ditandatangani digital ${formatDateTimeWIB(stamp.signedAt)}.` : "Belum disetujui.",
    x,
    y + 42,
  );
  y += 52;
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
  doc.save(letterFileName(letter.number));
}
