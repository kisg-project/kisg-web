import { CONTRACT_SALARY_LABEL, CONTRACT_STATUS_LABEL } from "@/config/contracts";
import { EMPLOYMENT_STATUS_LABEL } from "@/config/hr";
import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import type { ContractDocument, ContractStamp } from "./types";
import { contractValues, fillPlaceholders } from "./utils";

const PAGE = { width: 210, height: 297, margin: 20, top: 38, bottom: 22 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
};
const LOGO = { width: 30, height: 30 * (572 / 966) };
const SIGNED: readonly ContractDocument["status"][] = [
  "ditandatangani",
  "terjadwal",
  "berlaku",
  "diganti",
];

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

export function contractFileName(number: string): string {
  return `kontrak-kerja-${number.toLowerCase()}.pdf`;
}

export function contractSummaryRows(contract: ContractDocument): [string, string][] {
  return [
    ["Nomor", contract.number],
    ["Status kerja", EMPLOYMENT_STATUS_LABEL[contract.employmentStatus]],
    ["Jabatan", contract.positionName],
    ["Lokasi kerja", contract.workLocation ?? "Sesuai penugasan perusahaan"],
    ["Mulai", formatDateWIB(contract.startsOn)],
    ["Berakhir", contract.endsOn ? formatDateWIB(contract.endsOn) : "Waktu tidak tertentu"],
    [CONTRACT_SALARY_LABEL[contract.employmentStatus], formatRupiah(contract.baseSalary)],
    ...(contract.employmentStatus === "harian" || contract.employmentStatus === "magang"
      ? []
      : [["Tunjangan tetap per bulan", formatRupiah(contract.allowance)] as [string, string]]),
  ];
}

function roleLabel(role: string): string {
  return isAppRole(role) ? ROLE_LABELS[role] : role;
}

export async function downloadContractPdf(
  contract: ContractDocument,
  verifyBase: string,
): Promise<void> {
  const [{ jsPDF }, QRCode, logo] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    logoDataUrl(),
  ]);
  const qrOf = (stamp: ContractStamp | null) =>
    stamp
      ? QRCode.toDataURL(`${verifyBase}/verifikasi/${stamp.verifyCode}`, {
          errorCorrectionLevel: "M",
          margin: 1,
          width: 300,
        })
      : Promise.resolve(null);
  const [companyQr, employeeQr] = await Promise.all([
    qrOf(contract.companyStamp),
    qrOf(contract.employeeStamp),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const right = PAGE.width - PAGE.margin;
  const width = right - PAGE.margin;
  const generated = formatDateTimeWIB(new Date());
  const values = contractValues({
    fullName: contract.fullName,
    nip: contract.nip,
    positionName: contract.positionName,
    workLocation: contract.workLocation,
    startsOn: contract.startsOn,
    endsOn: contract.endsOn,
    baseSalary: contract.baseSalary,
    allowance: contract.allowance,
    company: siteConfig.legalName,
  });
  doc.setProperties({
    title: `${contract.title} ${contract.number}`,
    author: siteConfig.legalName,
  });

  const header = () => {
    if (logo) doc.addImage(logo, "PNG", PAGE.margin, 10, LOGO.width, LOGO.height);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.primary);
    doc.text(siteConfig.legalName, right, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(`${contract.title}, ${contract.number}`, right, 19, { align: "right" });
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
  const paragraph = (text: string, size = 9.5, gap = 3) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(...COLOR.text);
    for (const line of doc.splitTextToSize(text, width) as string[]) {
      ensure(5);
      doc.text(line, PAGE.margin, y);
      y += size * 0.47;
    }
    y += gap;
  };

  header();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLOR.text);
  doc.text(contract.title, PAGE.width / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(`Nomor ${contract.number}`, PAGE.width / 2, y, { align: "center" });
  y += 5;
  if (!SIGNED.includes(contract.status)) {
    doc.setTextColor(...COLOR.primary);
    doc.text(`${CONTRACT_STATUS_LABEL[contract.status]}, belum ditandatangani`, PAGE.width / 2, y, {
      align: "center",
    });
    y += 5;
  }
  y += 5;

  const company = contract.companyStamp;
  paragraph("Perjanjian ini dibuat oleh dan antara:");
  paragraph(
    `1. ${siteConfig.legalName}, beralamat di ${formatOfficeAddress()}, dalam hal ini diwakili oleh ${company ? `${company.signerName} selaku ${roleLabel(company.signerRole)}` : "Direktur Utama"}, selanjutnya disebut Pihak Pertama.`,
  );
  const birth = [contract.birthPlace, contract.birthDate ? formatDateWIB(contract.birthDate) : null]
    .filter(Boolean)
    .join(", ");
  paragraph(
    `2. ${contract.fullName}${contract.nip ? `, NIP ${contract.nip}` : ""}${birth ? `, lahir di ${birth}` : ""}${contract.address ? `, beralamat di ${contract.address}` : ""}, selanjutnya disebut Pihak Kedua.`,
  );
  paragraph(
    "Kedua pihak sepakat mengikatkan diri dalam perjanjian dengan ketentuan berikut.",
    9.5,
    4,
  );

  const rows = contractSummaryRows(contract);
  ensure(rows.length * 6 + 6);
  doc.setDrawColor(...COLOR.muted);
  doc.setLineWidth(0.2);
  doc.rect(PAGE.margin, y - 4, width, rows.length * 6 + 3);
  for (const [label, value] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(label, PAGE.margin + 4, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLOR.text);
    doc.text(value, PAGE.margin + 62, y);
    y += 6;
  }
  y += 6;

  const clauses = [
    ...contract.clauses,
    ...(contract.extraTerms ? [{ title: "Ketentuan tambahan", body: contract.extraTerms }] : []),
  ];
  clauses.forEach((clause, index) => {
    ensure(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLOR.text);
    doc.text(
      `Pasal ${String(index + 1)}. ${fillPlaceholders(clause.title, values)}`,
      PAGE.margin,
      y,
    );
    y += 5;
    paragraph(fillPlaceholders(clause.body, values), 9.5, 4);
  });

  ensure(62);
  y += 4;
  const half = width / 2;
  const signer = (
    x: number,
    party: string,
    name: string,
    stamp: ContractStamp | null,
    qr: string | null,
    meterai: boolean,
  ) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.text);
    doc.text(party, x, y);
    if (qr) doc.addImage(qr, "PNG", x, y + 3, 22, 22);
    if (meterai) {
      doc.setDrawColor(...COLOR.muted);
      doc.setLineDashPattern([1, 1], 0);
      doc.rect(x + 26, y + 4, 24, 18);
      doc.setLineDashPattern([], 0);
      doc.setFontSize(7.5);
      doc.setTextColor(...COLOR.muted);
      doc.text("Meterai", x + 38, y + 14, { align: "center" });
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.text);
    doc.text(name, x, y + 32);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.muted);
    const note = stamp
      ? `Ditandatangani digital ${formatDateTimeWIB(stamp.signedAt)}. Pindai QR untuk cek keaslian.`
      : "Belum ditandatangani.";
    doc.text(doc.splitTextToSize(note, half - 6) as string[], x, y + 37);
  };
  signer(
    PAGE.margin,
    "Pihak Pertama,",
    company?.signerName ?? siteConfig.legalName,
    company,
    companyQr,
    false,
  );
  signer(
    PAGE.margin + half,
    "Pihak Kedua,",
    contract.fullName,
    contract.employeeStamp,
    employeeQr,
    true,
  );
  if (contract.meteraiSerial) {
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(`Nomor seri meterai ${contract.meteraiSerial}`, PAGE.margin + half, y + 46);
  }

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
  doc.save(contractFileName(contract.number));
}
