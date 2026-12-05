import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { EMPLOYMENT_LABEL, MARITAL_LABEL, RECOMMENDATION_LABEL } from "@/config/sales";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import type { ConsumerAnalysis } from "../queries";

const PAGE = { width: 210, height: 297, margin: 18 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };
const STATUS_LABEL = {
  menunggu: "Menunggu persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
};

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

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

export async function downloadAnalysisPdf(
  analysis: ConsumerAnalysis,
  verifyBase: string,
): Promise<void> {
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
    doc.text("ANALISA KONSUMEN", right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.muted);
    doc.text(analysis.number, right, 19, { align: "right" });
    doc.text(formatDateWIB(analysis.createdAt), right, 24, { align: "right" });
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
  let y = 38;
  const ensure = (space: number) => {
    if (y > PAGE.height - space) {
      doc.addPage();
      header();
      y = 38;
    }
  };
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
      columnStyles: { 0: { cellWidth: 70, fontStyle: "bold" }, 1: { halign: "right" } },
      didDrawPage: () => {
        header();
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };
  const paragraph = (title: string, text: string) => {
    ensure(40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.text);
    doc.text(title, PAGE.margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    for (const line of doc.splitTextToSize(text, width) as string[]) {
      ensure(25);
      doc.text(line, PAGE.margin, y);
      y += 4.4;
    }
    y += 3;
  };

  header();
  table("Data diri", [
    ["Nama sesuai KTP", analysis.fullName],
    ["Nomor HP", formatPhoneDisplay(analysis.leadPhone)],
    ["NIK", analysis.nik ?? "-"],
    ["Tanggal lahir", analysis.birthDate ? formatDateWIB(analysis.birthDate) : "-"],
    ["Status pernikahan", MARITAL_LABEL[analysis.maritalStatus]],
    ["Jumlah tanggungan", `${String(analysis.dependents)} orang`],
    ["Alamat", analysis.address ?? "-"],
  ]);
  table("Pekerjaan", [
    ["Jenis pekerjaan", EMPLOYMENT_LABEL[analysis.employmentType]],
    ["Tempat kerja atau usaha", analysis.employer ?? "-"],
    ["Jabatan", analysis.jobTitle ?? "-"],
    ["Lama bekerja", analysis.workYears !== null ? `${String(analysis.workYears)} tahun` : "-"],
  ]);
  table("Penghasilan dan pengeluaran per bulan", [
    ["Penghasilan", formatRupiah(analysis.monthlyIncome)],
    ["Penghasilan pasangan", formatRupiah(analysis.spouseIncome)],
    ["Penghasilan lain", formatRupiah(analysis.otherIncome)],
    ["Total penghasilan", formatRupiah(analysis.totalIncome)],
    ["Cicilan berjalan", formatRupiah(analysis.existingInstallments)],
    ["Biaya hidup", formatRupiah(analysis.livingCost)],
  ]);
  table("Hasil analisa", [
    [
      "Rumah",
      analysis.unitCode
        ? `${analysis.unitCode}, ${analysis.projectName ?? "-"}`
        : "Belum pilih unit",
    ],
    ["Harga rumah", formatRupiah(analysis.price)],
    ["Kemampuan uang muka", formatRupiah(analysis.dpCapacity)],
    ["Rasio cicilan sekarang", percent(analysis.currentRatio)],
    ["Batas rasio cicilan", percent(analysis.maxRatio)],
    ["Kemampuan cicilan maksimal", `${formatRupiah(analysis.maxInstallment)} per bulan`],
    [
      `Perkiraan angsuran KPR ${String(analysis.kprTenorYears)} tahun, bunga ${percent(analysis.kprRatePercent)}`,
      `${formatRupiah(analysis.kprInstallment)} per bulan`,
    ],
    ["Rasio dengan KPR", percent(analysis.kprRatio)],
    ["Rekomendasi", RECOMMENDATION_LABEL[analysis.recommendation]],
    ["Status", STATUS_LABEL[analysis.status]],
  ]);
  if (analysis.reasons.length > 0) {
    paragraph("Catatan analisa", analysis.reasons.map((reason) => `- ${reason}`).join("\n"));
  }
  paragraph("Kesimpulan marketing", analysis.conclusion);

  ensure(40);
  y += 4;
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR.text);
  doc.text(`Diajukan oleh ${analysis.requestedByName ?? "-"}`, PAGE.margin, y);
  y += 8;
  for (const stamp of analysis.stamps) {
    ensure(40);
    const role = isAppRole(stamp.signerRole) ? ROLE_LABELS[stamp.signerRole] : stamp.signerRole;
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.text);
    doc.text(
      `${stamp.decision === "disetujui" ? "Disetujui" : "Ditolak"} secara digital oleh ${stamp.signerName}`,
      PAGE.margin,
      y,
    );
    doc.text(`${role}, ${formatDateTimeWIB(stamp.signedAt)}`, PAGE.margin, y + 5);
    let next = y + 10;
    if (stamp.note) {
      const note = doc.splitTextToSize(`Catatan: ${stamp.note}`, width) as string[];
      doc.text(note, PAGE.margin, next);
      next += note.length * 4;
    }
    doc.setTextColor(...COLOR.primary);
    doc.text(`Cek keaslian: ${verifyBase}/verifikasi/${stamp.verifyCode}`, PAGE.margin, next);
    y = next + 9;
  }
  doc.setTextColor(...COLOR.muted);
  doc.setFontSize(8.5);
  ensure(30);
  doc.text(
    doc.splitTextToSize(`${siteConfig.legalName}, ${formatOfficeAddress()}`, width) as string[],
    PAGE.margin,
    y,
  );
  footer();
  doc.save(`${analysis.number.replaceAll("/", "-").toLowerCase()}.pdf`);
}
