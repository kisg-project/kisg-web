import QRCode from "qrcode";

export async function qrSvg(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    color: { dark: "#000000", light: "#ffffff" },
  });
  return svg
    .replace("<svg ", '<svg aria-hidden="true" focusable="false" ')
    .replaceAll('fill="#000000"', 'fill="currentColor"')
    .replaceAll('stroke="#000000"', 'stroke="currentColor"');
}
