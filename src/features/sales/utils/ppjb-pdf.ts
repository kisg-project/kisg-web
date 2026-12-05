import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import type { PpjbDocument } from "../queries";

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

export function ppjbFileName(document: Pick<PpjbDocument, "ppjbNumber">): string {
  return `${document.ppjbNumber.replaceAll("/", "-").toLowerCase()}.pdf`;
}

export async function downloadPpjbPdf(document: PpjbDocument, verifyBase: string): Promise<void> {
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
    doc.setFontSize(11.5);
    doc.setTextColor(...COLOR.primary);
    doc.text("PERJANJIAN PENGIKATAN JUAL BELI", right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(document.ppjbNumber, right, 19, { align: "right" });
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
  const ensure = (space: number) => {
    if (y > PAGE.height - space) {
      doc.addPage();
      header();
      y = 38;
    }
  };

  header();
  let y = 38;
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(
    doc.splitTextToSize(
      "Perjanjian ini dibuat oleh dan antara para pihak berikut, yang sepakat mengikatkan diri untuk jual beli rumah dengan ketentuan di bawah.",
      width,
    ) as string[],
    PAGE.margin,
    y,
  );
  y += 10;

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
  table("Pihak pertama (penjual)", [
    ["Nama badan usaha", siteConfig.legalName],
    ["Alamat", formatOfficeAddress()],
    ["Diwakili oleh", `${document.signerName}, ${document.signerTitle}`],
  ]);
  table("Pihak kedua (pembeli)", [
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
  ]);
  table("Objek jual beli", [
    ["Proyek", document.projectName],
    ["Unit", document.unitCode],
    ["Tipe", document.typeName ?? "-"],
    [
      "Luas tanah / bangunan",
      `${document.landArea !== null ? String(document.landArea) : "-"} m2 / ${document.buildingArea !== null ? String(document.buildingArea) : "-"} m2`,
    ],
    ["Harga jual", formatRupiah(document.finalPrice)],
    ["Cara bayar", PAYMENT_METHOD_LABEL[document.paymentMethod]],
    ["Nomor SPR", document.sprNumber ?? "-"],
  ]);

  ensure(60);
  autoTable(doc, {
    startY: y,
    margin: { left: PAGE.margin, right: PAGE.margin, top: 36, bottom: 20 },
    head: [["No", "Jadwal pembayaran", "Jatuh tempo", "Nominal"]],
    body: document.schedule.map((item, index) => [
      String(index + 1),
      item.label,
      item.dueDate ? formatDateWIB(item.dueDate) : "Sesuai pencairan bank",
      formatRupiah(item.amount),
    ]),
    foot: [
      [
        "",
        "Total",
        "",
        formatRupiah(document.schedule.reduce((sum, item) => sum + item.amount, 0)),
      ],
    ],
    theme: "grid",
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: { fontSize: 9, cellPadding: 1.8, textColor: [...COLOR.text] },
    headStyles: { fillColor: [...COLOR.primary], textColor: [255, 255, 255], fontStyle: "bold" },
    footStyles: { fillColor: [235, 241, 239], textColor: [...COLOR.text], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 10, halign: "right" },
      2: { cellWidth: 40, halign: "center" },
      3: { cellWidth: 40, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section !== "body" && data.column.index === 3) data.cell.styles.halign = "right";
      if (data.section !== "body" && data.column.index === 2) data.cell.styles.halign = "center";
    },
    didDrawPage: () => {
      header();
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  ensure(50);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Pasal-pasal perjanjian", PAGE.margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(document.terms, width) as string[];
  for (const line of lines) {
    ensure(25);
    doc.text(line, PAGE.margin, y);
    y += 4.4;
  }

  ensure(80);
  y += 8;
  const half = width / 2;
  doc.setFontSize(9.5);
  doc.text("Pihak pertama,", PAGE.margin, y);
  doc.text("Pihak kedua,", PAGE.margin + half, y);
  if (document.approval) {
    doc.setFontSize(8.5);
    doc.text(`Disetujui secara digital oleh ${document.approval.signerName}`, PAGE.margin, y + 10);
    const role = isAppRole(document.approval.signerRole)
      ? ROLE_LABELS[document.approval.signerRole]
      : document.approval.signerRole;
    doc.text(`${role}, ${formatDateTimeWIB(document.approval.signedAt)}`, PAGE.margin, y + 15);
    doc.setTextColor(...COLOR.primary);
    doc.text(
      doc.splitTextToSize(
        `Cek keaslian: ${verifyBase}/verifikasi/${document.approval.verifyCode}`,
        half - 4,
      ) as string[],
      PAGE.margin,
      y + 21,
    );
    doc.setTextColor(...COLOR.text);
  }
  doc.setDrawColor(...COLOR.muted);
  doc.setLineDashPattern([1, 1], 0);
  doc.rect(PAGE.margin + half + 2, y + 4, 26, 18);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.muted);
  doc.text("e-Meterai", PAGE.margin + half + 15, y + 14, { align: "center" });
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(`${document.signerName}, ${document.signerTitle}`, PAGE.margin, y + 36);
  doc.text(buyer.fullName, PAGE.margin + half, y + 36);
  footer();
  doc.save(ppjbFileName(document));
}
