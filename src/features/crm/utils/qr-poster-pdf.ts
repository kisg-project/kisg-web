import { formatOfficeAddress, siteConfig } from "@/config/site";

const PAGE = { width: 210, height: 297, margin: 20 };
const COLOR = {
  primary: [15, 109, 95] as const,
  text: [45, 53, 51] as const,
  muted: [87, 96, 94] as const,
};
const LOGO = { width: 44, height: 44 * (572 / 966) };
const QR_SIZE = 120;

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

export function qrPosterFileName(slug: string): string {
  return `qr-buku-tamu-${slug}.pdf`;
}

export async function downloadQrPoster({
  url,
  slug,
  projectName,
}: {
  url: string;
  slug: string;
  projectName: string;
}): Promise<void> {
  const [{ jsPDF }, QRCode, logo] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    logoDataUrl(),
  ]);
  const qr = await QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 1024,
    color: { dark: "#000000", light: "#ffffff" },
  });
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const center = PAGE.width / 2;
  const width = PAGE.width - PAGE.margin * 2;

  doc.addImage(logo, "PNG", center - LOGO.width / 2, 24, LOGO.width, LOGO.height);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...COLOR.primary);
  doc.text("Buku tamu", center, 68, { align: "center" });
  doc.setFontSize(18);
  doc.setTextColor(...COLOR.text);
  doc.text(doc.splitTextToSize(projectName, width) as string[], center, 80, { align: "center" });

  const top = 96;
  doc.addImage(qr, "PNG", center - QR_SIZE / 2, top, QR_SIZE, QR_SIZE);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(14);
  doc.text("Pindai dengan kamera HP untuk mengisi buku tamu.", center, top + QR_SIZE + 14, {
    align: "center",
  });
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.muted);
  doc.text(doc.splitTextToSize(url, width) as string[], center, top + QR_SIZE + 22, {
    align: "center",
  });

  doc.setFontSize(9);
  doc.text(siteConfig.legalName, center, PAGE.height - 22, { align: "center" });
  doc.text(
    doc.splitTextToSize(formatOfficeAddress(), width) as string[],
    center,
    PAGE.height - 17,
    { align: "center" },
  );
  doc.save(qrPosterFileName(slug));
}
