import { z } from "zod";

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const leaveReportExportSchema = z.object({
  month: z.string({ error: "Pilih bulan." }).regex(MONTH, "Pilih bulan."),
  format: z.enum(["xlsx", "pdf"]),
});
export type LeaveReportExportInput = z.infer<typeof leaveReportExportSchema>;
