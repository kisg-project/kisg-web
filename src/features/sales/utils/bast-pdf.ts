import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay } from "@/lib/format";
import type { BastDocument } from "../queries";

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

export function bastFileName(document: Pick<BastDocument, "bastNumber">): string {
  return `${document.bastNumber.replaceAll("/", "-").toLowerCase()}.pdf`;
}

export async function downloadBastPdf(document: BastDocument): Promise<void> {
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
    doc.text("BERITA ACARA SERAH TERIMA", right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(document.bastNumber, right, 19, { align: "right" });
    doc.setDrawColor(...COLOR.primary);
    doc.line(PAGE.margin, 30, right, 30);
  };

  header();
  let y = 38;
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(
    doc.splitTextToSize(
      `Pada tanggal ${formatDateWIB(document.handoverDate)}, pihak pertama menyerahkan dan pihak kedua menerima unit rumah berikut beserta kuncinya.`,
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
      rowPageBreak: "avoid",
      styles: { fontSize: 9, cellPadding: 1.8, textColor: [...COLOR.text] },
      headStyles: { fillColor: [...COLOR.primary], textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 52, fontStyle: "bold" } },
      didDrawPage: () => {
        header();
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  table("Pihak pertama", [
    ["Nama badan usaha", siteConfig.legalName],
    ["Alamat", formatOfficeAddress()],
    ["Diwakili oleh", `${document.signerName}, ${document.signerTitle}`],
  ]);
  table("Pihak kedua", [
    ["Nama sesuai KTP", document.buyer.fullName],
    ["NIK", document.buyer.nik],
    ["Alamat", document.buyer.address],
    ["Nomor HP", formatPhoneDisplay(document.buyer.phone)],
  ]);
  table("Unit yang diserahkan", [
    ["Proyek", document.projectName],
    ["Unit", document.unitCode],
    ["Tipe", document.typeName ?? "-"],
    [
      "Luas tanah / bangunan",
      `${document.landArea !== null ? String(document.landArea) : "-"} m2 / ${document.buildingArea !== null ? String(document.buildingArea) : "-"} m2`,
    ],
    ["Nomor PPJB", document.ppjbNumber ?? "-"],
    [
      "Akta jual beli",
      document.ajbNumber
        ? `${document.ajbNumber}${document.ppatName ? `, ${document.ppatName}` : ""}`
        : "-",
    ],
    ["Tanggal akad", document.akadDate ? formatDateWIB(document.akadDate) : "-"],
  ]);
  table("Kelengkapan", [
    ["Jumlah kunci", `${String(document.keys)} buah`],
    ["Angka meter listrik", document.meterElectric ?? "-"],
    ["Angka meter air", document.meterWater ?? "-"],
    ["Catatan", document.note ?? "-"],
  ]);

  if (y > PAGE.height - 70) {
    doc.addPage();
    header();
    y = 38;
  }
  doc.setFontSize(9.5);
  doc.text(
    doc.splitTextToSize(
      "Pihak kedua telah memeriksa unit dan menerimanya dalam keadaan sesuai perjanjian. Berita acara ini dibuat rangkap dua dan ditandatangani kedua pihak.",
      width,
    ) as string[],
    PAGE.margin,
    y,
  );
  y += 16;
  const half = width / 2;
  doc.text("Pihak pertama,", PAGE.margin, y);
  doc.text("Pihak kedua,", PAGE.margin + half, y);
  doc.text(`${document.signerName}, ${document.signerTitle}`, PAGE.margin, y + 28);
  doc.text(document.buyer.fullName, PAGE.margin + half, y + 28);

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
  doc.save(bastFileName(document));
}
