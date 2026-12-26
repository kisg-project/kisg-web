"use server";

import { LEAVE_ROLES } from "@/config/leave";
import { logExport } from "@/lib/export/audit";
import { roleActionClient } from "@/lib/safe-action";
import { getLeaveReport } from "./queries";
import { leaveReportExportSchema } from "./schemas";
import { leaveReportExport } from "./utils";

export const exportLeaveReportAction = roleActionClient(LEAVE_ROLES)
  .inputSchema(leaveReportExportSchema)
  .action(async ({ parsedInput, ctx }) => {
    const report = await getLeaveReport({ id: ctx.userId, roles: ctx.roles }, parsedInput.month);
    const file = leaveReportExport(report, new Date().toISOString());
    await logExport(ctx.supabase, "laporan_cuti_lembur", {
      format: parsedInput.format,
      month: parsedInput.month,
      leaves: report.leaves.length,
      overtime: report.overtime.length,
    });
    return file;
  });
