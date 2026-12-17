import { formatOfficeAddress, siteConfig } from "@/config/site";
import { formatDateWIB } from "@/lib/format";

const CARD = { width: 85.6, height: 53.98 };
const COLOR = {
  primary: [15, 109, 95] as const,
  accent: [215, 174, 95] as const,
  text: [33, 41, 39] as const,
  muted: [87, 96, 94] as const,
  white: [255, 255, 255] as const,
};

export interface EmployeeCardPdf {
  fullName: string;
  nip: string;
  position: { title: string; department: string | null } | null;
  verifyUrl: string;
  issuedAt: string;
  rfidUid: string | null;
  avatarUrl: string | null;
}

export function employeeCardFileName(nip: string): string {
  return `kartu-pegawai-${nip.toLowerCase()}.pdf`;
}

async function imageData(src: string, size?: number): Promise<string | null> {
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const width = size ?? bitmap.width;
    const height = size ?? bitmap.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    if (size) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      const side = Math.min(bitmap.width, bitmap.height);
      context.drawImage(
        bitmap,
        (bitmap.width - side) / 2,
        (bitmap.height - side) / 2,
        side,
        side,
        0,
        0,
        size,
        size,
      );
    } else {
      context.drawImage(bitmap, 0, 0);
    }
    bitmap.close();
    return size ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

export async function downloadEmployeeCard(card: EmployeeCardPdf): Promise<void> {
  const [{ jsPDF }, QRCode, logo, photo] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    imageData(siteConfig.logo.lightSrc),
    card.avatarUrl ? imageData(card.avatarUrl, 600) : Promise.resolve(null),
  ]);
  const qr = await QRCode.toDataURL(card.verifyUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 600,
    color: { dark: "#000000", light: "#ffffff" },
  });
  const doc = new jsPDF({
    unit: "mm",
    format: [CARD.width, CARD.height],
    orientation: "landscape",
  });
  doc.setProperties({ title: `Kartu pegawai ${card.fullName}`, author: siteConfig.legalName });

  doc.setFillColor(...COLOR.primary);
  doc.rect(0, 0, CARD.width, 11, "F");
  if (logo) {
    const logoWidth = 13;
    doc.addImage(logo, "PNG", 4, 1.6, logoWidth, logoWidth * (572 / 966));
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR.white);
  doc.text("Kartu pegawai", CARD.width - 4, 5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(5);
  doc.text(siteConfig.legalName, CARD.width - 4, 8.2, { align: "right" });

  const photoSize = 21;
  if (photo) {
    doc.addImage(photo, "JPEG", 4, 15, photoSize, photoSize);
  } else {
    doc.setDrawColor(...COLOR.muted);
    doc.rect(4, 15, photoSize, photoSize);
  }

  const textX = 4 + photoSize + 4;
  const textWidth = CARD.width - textX - 22;
  doc.setTextColor(...COLOR.text);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const name = doc.splitTextToSize(card.fullName, textWidth) as string[];
  doc.text(name.slice(0, 2), textX, 18.5);
  let y = 18.5 + Math.min(name.length, 2) * 3.6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR.muted);
  for (const line of [card.position?.title, card.position?.department]) {
    if (!line) continue;
    const lines = doc.splitTextToSize(line, textWidth) as string[];
    doc.text(lines.slice(0, 2), textX, y);
    y += Math.min(lines.length, 2) * 2.8;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.primary);
  doc.text(card.nip, textX, Math.max(y + 2, 33));

  const qrSize = 17;
  doc.addImage(qr, "PNG", CARD.width - qrSize - 3.5, 15, qrSize, qrSize);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(4.5);
  doc.setTextColor(...COLOR.muted);
  doc.text("Pindai untuk cek keaslian", CARD.width - 3.5 - qrSize / 2, 15 + qrSize + 2.5, {
    align: "center",
  });

  doc.setFillColor(...COLOR.accent);
  doc.rect(0, CARD.height - 2.2, CARD.width, 2.2, "F");

  doc.addPage([CARD.width, CARD.height], "landscape");
  doc.setFillColor(...COLOR.primary);
  doc.rect(0, 0, CARD.width, 4, "F");
  doc.setTextColor(...COLOR.text);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(`Kartu ini milik ${siteConfig.legalName}.`, 5, 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...COLOR.muted);
  const back = [
    "Kartu tidak boleh dipinjamkan. Kalau menemukan kartu ini, kembalikan ke kantor:",
    formatOfficeAddress(),
    `WhatsApp ${siteConfig.whatsapp.display}`,
  ];
  let backY = 16;
  for (const line of back) {
    const lines = doc.splitTextToSize(line, CARD.width - 10) as string[];
    doc.text(lines, 5, backY);
    backY += lines.length * 2.8 + 1;
  }
  doc.setFontSize(5.5);
  doc.text(`Diterbitkan ${formatDateWIB(card.issuedAt)}`, 5, CARD.height - 9);
  if (card.rfidUid) doc.text(`UID RFID ${card.rfidUid}`, 5, CARD.height - 6);
  doc.setFillColor(...COLOR.accent);
  doc.rect(0, CARD.height - 2.2, CARD.width, 2.2, "F");

  doc.save(employeeCardFileName(card.nip));
}
