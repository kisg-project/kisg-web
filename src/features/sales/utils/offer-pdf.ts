import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import type { SalesOffer } from "../queries";

const PAGE = { width: 210, height: 297, margin: 18 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
  soft: [231, 243, 240] as const,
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

export function offerFileName(offer: Pick<SalesOffer, "number">): string {
  return `${offer.number.replaceAll("/", "-").toLowerCase()}.pdf`;
}

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

export function offerTerms(offer: SalesOffer): string[] {
  return [
    `Harga dan promo berlaku sampai ${formatDateWIB(offer.validUntil)}. Setelah itu harga mengikuti daftar harga terbaru.`,
    offer.bookingFee > 0
      ? `Unit dikunci setelah booking fee ${formatRupiah(offer.bookingFee)} dibayar. Booking fee menjadi bagian dari pembayaran.`
      : "Unit dikunci setelah booking dikonfirmasi marketing.",
    "Tanggal jatuh tempo di rincian dihitung dari tanggal penawaran dan disesuaikan dengan tanggal booking.",
    ...(offer.method === "kpr"
      ? [
          "Angsuran KPR adalah perkiraan dengan bunga tetap selama tenor. Besaran akhir mengikuti persetujuan dan ketentuan bank.",
        ]
      : []),
    "Penawaran ini bukan bukti pemesanan. Pemesanan sah setelah SPR ditandatangani.",
  ];
}

export async function downloadOfferPdf(offer: SalesOffer): Promise<void> {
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
    doc.text("PENAWARAN HARGA", right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(offer.number, right, 19, { align: "right" });
    doc.text(formatDateWIB(offer.createdAt), right, 24, { align: "right" });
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
  const lastY = () =>
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  header();
  let y = 38;
  doc.setTextColor(...COLOR.text);
  doc.setFontSize(9.5);
  doc.text(`Kepada Yth. ${offer.leadName}`, PAGE.margin, y);
  doc.setTextColor(...COLOR.muted);
  doc.text(formatPhoneDisplay(offer.leadPhone), PAGE.margin, y + 5);
  doc.setTextColor(...COLOR.text);
  y += 12;
  doc.text(
    doc.splitTextToSize(
      `Berikut penawaran harga dan simulasi pembayaran unit ${offer.unitCode} di ${offer.projectName}.`,
      width,
    ) as string[],
    PAGE.margin,
    y,
  );
  y += 8;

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
      columnStyles: { 0: { cellWidth: 62, fontStyle: "bold" }, 1: { halign: "right" } },
      didDrawPage: () => {
        header();
      },
    });
    y = lastY();
  };

  table("Data unit", [
    ["Proyek", offer.projectName],
    ["Unit", offer.unitCode],
    ["Tipe", offer.typeName ?? "-"],
    [
      "Luas tanah / bangunan",
      `${offer.landArea !== null ? String(offer.landArea) : "-"} m2 / ${offer.buildingArea !== null ? String(offer.buildingArea) : "-"} m2`,
    ],
  ]);

  const price: [string, string][] = [
    ["Harga unit", formatRupiah(offer.listPrice)],
    ...(offer.discount > 0
      ? ([
          [`Potongan ${offer.promoName ?? "promo"}`, `- ${formatRupiah(offer.discount)}`],
        ] satisfies [string, string][])
      : []),
    ["Harga akhir", formatRupiah(offer.finalPrice)],
    ["Cara bayar", PAYMENT_METHOD_LABEL[offer.method]],
    ["Booking fee", formatRupiah(offer.bookingFee)],
  ];
  if (offer.method === "kpr" || offer.method === "inhouse") {
    price.push(["Uang muka (termasuk booking fee)", formatRupiah(offer.downPayment)]);
  }
  if (offer.method === "kpr") {
    price.push(
      [
        "Perkiraan pinjaman KPR",
        formatRupiah(offer.finalPrice - Math.max(offer.downPayment, offer.bookingFee)),
      ],
      ["Tenor", `${String(offer.kprTenorYears ?? 0)} tahun`],
      ["Bunga simulasi", `${percent(offer.kprRatePercent ?? 0)} per tahun`],
      ["Perkiraan angsuran", `${formatRupiah(offer.monthlyEstimate ?? 0)} per bulan`],
    );
  }
  if ((offer.method === "cash_bertahap" || offer.method === "inhouse") && offer.months) {
    price.push(
      ["Jumlah angsuran", `${String(offer.months)} kali`],
      ["Angsuran per bulan", formatRupiah(offer.monthlyEstimate ?? 0)],
    );
  }
  table("Harga dan cara bayar", price);

  autoTable(doc, {
    startY: y,
    margin: { left: PAGE.margin, right: PAGE.margin, top: 36, bottom: 20 },
    head: [["Rincian pembayaran", "Jatuh tempo", "Nominal"]],
    body: offer.lines.map((line) => [
      line.label,
      line.dueDate ? formatDateWIB(line.dueDate) : "Setelah akad kredit",
      formatRupiah(line.amount),
    ]),
    foot: [["Total", "", formatRupiah(offer.lines.reduce((sum, line) => sum + line.amount, 0))]],
    showHead: "everyPage",
    showFoot: "lastPage",
    theme: "grid",
    rowPageBreak: "avoid",
    styles: { fontSize: 9, cellPadding: 1.8, textColor: [...COLOR.text] },
    headStyles: { fillColor: [...COLOR.primary], textColor: [255, 255, 255], fontStyle: "bold" },
    footStyles: { fillColor: [...COLOR.soft], textColor: [...COLOR.text], fontStyle: "bold" },
    columnStyles: { 1: { halign: "center", cellWidth: 42 }, 2: { halign: "right", cellWidth: 46 } },
    didParseCell: (data) => {
      if (data.column.index === 1) data.cell.styles.halign = "center";
      if (data.column.index === 2) data.cell.styles.halign = "right";
    },
    didDrawPage: () => {
      header();
    },
  });
  y = lastY();

  if (offer.note) {
    ensure(40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Catatan", PAGE.margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(offer.note, width) as string[];
    doc.text(lines, PAGE.margin, y);
    y += lines.length * 4.4 + 4;
  }

  ensure(60);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Ketentuan", PAGE.margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  for (const [index, term] of offerTerms(offer).entries()) {
    const lines = doc.splitTextToSize(`${String(index + 1)}. ${term}`, width) as string[];
    ensure(25);
    doc.text(lines, PAGE.margin, y);
    y += lines.length * 4.4 + 1;
  }

  ensure(45);
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("Hubungi marketing", PAGE.margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(offer.marketingName ?? siteConfig.name, PAGE.margin, y + 5);
  doc.text(
    offer.marketingPhone ? formatPhoneDisplay(offer.marketingPhone) : siteConfig.whatsapp.display,
    PAGE.margin,
    y + 10,
  );
  doc.setTextColor(...COLOR.muted);
  doc.setFontSize(8.5);
  doc.text(
    doc.splitTextToSize(`${siteConfig.legalName}, ${formatOfficeAddress()}`, width) as string[],
    PAGE.margin,
    y + 17,
  );
  doc.setTextColor(...COLOR.text);
  footer();
  doc.save(offerFileName(offer));
}
