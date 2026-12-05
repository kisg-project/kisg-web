import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import type { SprDocument } from "../queries";

const PAGE = { width: 210, height: 297, margin: 18 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };

async function logoDataUrl(): Promise<string> {
  const response = await fetch(siteConfig.logo.src);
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

export function sprFileName(document: Pick<SprDocument, "sprNumber">): string {
  return `${document.sprNumber.replaceAll("/", "-").toLowerCase()}.pdf`;
}

export async function downloadSprPdf(document: SprDocument, verifyBase: string): Promise<void> {
  const [{ jsPDF }, { autoTable }, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    logoDataUrl(),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  const generated = formatDateTimeWIB(new Date());

  const header = () => {
    doc.addImage(logo, "PNG", PAGE.margin, 10, LOGO.width, LOGO.height);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...COLOR.primary);
    doc.text("SURAT PEMESANAN RUMAH", right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(document.sprNumber, right, 19, { align: "right" });
    doc.setDrawColor(...COLOR.primary);
    doc.line(PAGE.margin, 30, right, 30);
  };
  const footer = () => {
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) {
      doc.setPage(page);
      doc.setFontSize(8);
      doc.setTextColor(...COLOR.muted);
      doc.text(`${siteConfig.legalName}, dibuat ${generated}`, PAGE.margin, PAGE.height - 10);
      doc.text(`Halaman ${String(page)} dari ${String(pages)}`, right, PAGE.height - 10, {
        align: "right",
      });
    }
  };

  header();
  let y = 38;
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(
    doc.splitTextToSize(
      `Yang bertanda tangan di bawah ini menyatakan memesan satu unit rumah dari ${siteConfig.legalName}, beralamat di ${formatOfficeAddress()}, dengan data sebagai berikut.`,
      width,
    ) as string[],
    PAGE.margin,
    y,
  );
  y += 12;

  const table = (title: string, rows: [string, string][]) => {
    autoTable(doc, {
      startY: y,
      margin: { left: PAGE.margin, right: PAGE.margin, top: 36, bottom: 20 },
      head: [[title, ""]],
      body: rows,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 1.8, textColor: [...COLOR.text] },
      headStyles: { fillColor: [...COLOR.primary], textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 52, fontStyle: "bold" } },
      didDrawPage: () => {
        header();
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  const buyer = document.buyer;
  table("Data pembeli", [
    ["Nama sesuai KTP", buyer.fullName],
    ["NIK", buyer.nik],
    [
      "Tempat dan tanggal lahir",
      [buyer.birthPlace, buyer.birthDate ? formatDateWIB(buyer.birthDate) : null]
        .filter(Boolean)
        .join(", ") || "-",
    ],
    ["Alamat", buyer.address],
    ["Pekerjaan", buyer.occupation ?? "-"],
    ["Nomor HP", formatPhoneDisplay(buyer.phone)],
    ["Email", buyer.email ?? "-"],
  ]);
  table("Data unit dan harga", [
    ["Proyek", document.projectName],
    ["Unit", document.unitCode],
    ["Tipe", document.typeName ?? "-"],
    [
      "Luas tanah / bangunan",
      `${document.landArea !== null ? String(document.landArea) : "-"} m2 / ${document.buildingArea !== null ? String(document.buildingArea) : "-"} m2`,
    ],
    ["Harga jual", formatRupiah(document.finalPrice)],
    ["Booking fee (sudah dibayar)", formatRupiah(document.bookingFee)],
    ["Cara bayar", PAYMENT_METHOD_LABEL[document.paymentMethod]],
    ["Nomor booking", document.dealCode],
  ]);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  if (y > PAGE.height - 60) {
    doc.addPage();
    header();
    y = 38;
  }
  doc.text("Syarat dan ketentuan", PAGE.margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(document.terms, width) as string[];
  for (const line of lines) {
    if (y > PAGE.height - 25) {
      doc.addPage();
      header();
      y = 38;
    }
    doc.text(line, PAGE.margin, y);
    y += 4.4;
  }

  if (y > PAGE.height - 80) {
    doc.addPage();
    header();
    y = 38;
  }
  y += 8;
  const half = width / 2;
  doc.setFontSize(9.5);
  doc.text("Pembeli,", PAGE.margin, y);
  doc.text(`${siteConfig.legalName},`, PAGE.margin + half, y);
  doc.setDrawColor(...COLOR.muted);
  doc.setLineDashPattern([1, 1], 0);
  doc.rect(PAGE.margin + 2, y + 4, 26, 18);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.muted);
  doc.text("e-Meterai", PAGE.margin + 15, y + 14, { align: "center" });
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(buyer.fullName, PAGE.margin, y + 32);
  if (document.approval) {
    doc.setFontSize(8.5);
    doc.text(
      `Disetujui secara digital oleh ${document.approval.signerName}`,
      PAGE.margin + half,
      y + 10,
    );
    const role = isAppRole(document.approval.signerRole)
      ? ROLE_LABELS[document.approval.signerRole]
      : document.approval.signerRole;
    doc.text(
      `${role}, ${formatDateTimeWIB(document.approval.signedAt)}`,
      PAGE.margin + half,
      y + 15,
    );
    doc.setTextColor(...COLOR.primary);
    doc.text(
      doc.splitTextToSize(
        `Cek keaslian: ${verifyBase}/verifikasi/${document.approval.verifyCode}`,
        half - 2,
      ) as string[],
      PAGE.margin + half,
      y + 21,
    );
    doc.setTextColor(...COLOR.text);
  }
  footer();
  doc.save(sprFileName(document));
}
