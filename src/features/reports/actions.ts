"use server";

import { logExport } from "@/lib/export/audit";
import { toJakartaDateString } from "@/lib/format";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { crmReportExport } from "./export";
import { metaSpendEnabled } from "@/lib/meta";
import {
  getCrmReport,
  listCampaignReport,
  listLandingReport,
  listReportProjects,
  listSalesReport,
} from "./queries";
import {
  CRM_REPORT_ROLES,
  crmReportExportSchema,
  SALES_REPORT_ROLES,
  SPEND_EDIT_ROLES,
  spendIdSchema,
  spendSchema,
} from "./schemas";
import { resolvePeriod } from "./utils";

const spendClient = roleActionClient(SPEND_EDIT_ROLES);
const reportClient = roleActionClient(SALES_REPORT_ROLES);

function spendError(error: { code?: string; message: string }): Error {
  if (error.code === "23505") {
    return new ActionError(
      "Biaya untuk bulan, proyek, dan sumber ini sudah ada. Ubah biaya itu saja.",
    );
  }
  if (error.code === "42501" || error.code === "22023") return new ActionError(error.message);
  return new Error(`Biaya pemasaran gagal disimpan: ${error.message}`);
}

export const saveSpendAction = spendClient
  .inputSchema(spendSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.id) {
      const { data, error } = await ctx.supabase
        .from("marketing_spends")
        .update({ amount: parsedInput.amount, note: parsedInput.note })
        .eq("id", parsedInput.id)
        .select("id");
      if (error) throw spendError(error);
      if (data.length === 0) {
        throw new ActionError(
          "Biaya ini sudah dihapus atau tercatat otomatis. Muat ulang halaman.",
        );
      }
      return { id: parsedInput.id };
    }
    const { data, error } = await ctx.supabase
      .from("marketing_spends")
      .insert({
        month: `${parsedInput.month}-01`,
        project_id: parsedInput.projectId,
        source: parsedInput.source,
        amount: parsedInput.amount,
        note: parsedInput.note,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) throw spendError(error);
    return { id: data.id };
  });

export const deleteSpendAction = spendClient
  .inputSchema(spendIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_marketing_spend", {
      p_spend: parsedInput.spendId,
    });
    if (error) throw spendError(error);
    return { deleted: true };
  });

export const exportCrmReportAction = reportClient
  .inputSchema(crmReportExportSchema)
  .action(async ({ parsedInput, ctx }) => {
    const now = new Date();
    const period = resolvePeriod(parsedInput.period, toJakartaDateString(now));
    const project =
      (await listReportProjects()).find((item) => item.id === parsedInput.projectId) ?? null;
    const full = ctx.roles.some((role) => (CRM_REPORT_ROLES as readonly string[]).includes(role));
    const campaignsOn = full && metaSpendEnabled();
    const [report, sales, campaigns, landing] = await Promise.all([
      full ? getCrmReport(period, project?.id ?? null) : Promise.resolve(null),
      listSalesReport(period, project?.id ?? null),
      campaignsOn ? listCampaignReport(period, project?.id ?? null) : Promise.resolve(null),
      full ? listLandingReport(period, project?.id ?? null) : Promise.resolve(null),
    ]);
    const result = crmReportExport({
      report,
      sales,
      campaigns,
      landing,
      period,
      projectName: project?.name ?? null,
      generatedAt: now.toISOString(),
    });
    await logExport(ctx.supabase, "laporan_crm", {
      format: parsedInput.format,
      period: period.key,
      project: project?.id ?? null,
      sheets: result.sheets.length,
    });
    return result;
  });
