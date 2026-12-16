import { exportFileName, type ExportFormat, type ExportReport } from "./format";

export async function downloadReport(report: ExportReport, format: ExportFormat): Promise<void> {
  const blob =
    format === "xlsx"
      ? await (await import("./excel")).buildExcel(report)
      : await (await import("./pdf")).buildPdf(report);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(report, format);
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
