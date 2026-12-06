import "server-only";
import type { LeadSource } from "@/config/crm";
import type { DealStatus, PaymentMethod } from "@/config/sales";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { crmReportSchema, salesReportRowSchema, type CrmReport } from "./schemas";
import type { ReportPeriod } from "./utils";

export interface SalesReportRow {
  dealId: string;
  code: string;
  closedAt: string;
  projectName: string;
  unitCode: string;
  buyerName: string;
  marketingName: string | null;
  paymentMethod: PaymentMethod;
  status: DealStatus;
  listPrice: number;
  discount: number;
  finalPrice: number;
  paid: number;
}

export interface MarketingSpend {
  id: string;
  month: string;
  projectId: string | null;
  projectName: string | null;
  source: LeadSource | null;
  amount: number;
  note: string | null;
  isAuto: boolean;
}

export async function getCrmReport(
  period: ReportPeriod,
  projectId: string | null,
): Promise<CrmReport> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("crm_report", {
    p_from: period.from,
    p_to: period.to,
    ...(projectId ? { p_project: projectId } : {}),
  });
  if (error) throw new Error(`Laporan CRM gagal dimuat: ${error.message}`);
  return crmReportSchema.parse(data);
}

export async function listSalesReport(
  period: ReportPeriod,
  projectId: string | null,
): Promise<SalesReportRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("crm_sales_report", {
    p_from: period.from,
    p_to: period.to,
    ...(projectId ? { p_project: projectId } : {}),
  });
  if (error) throw new Error(`Laporan penjualan gagal dimuat: ${error.message}`);
  return salesReportRowSchema
    .array()
    .parse(data)
    .map((row) => ({
      dealId: row.deal_id,
      code: row.code,
      closedAt: row.closed_at,
      projectName: row.project_name,
      unitCode: row.unit_code,
      buyerName: row.buyer_name,
      marketingName: row.marketing_name,
      paymentMethod: row.payment_method,
      status: row.status,
      listPrice: row.list_price,
      discount: row.discount,
      finalPrice: row.final_price,
      paid: row.paid,
    }));
}

export async function listMarketingSpends(fromMonth: string): Promise<MarketingSpend[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("marketing_spends")
    .select("id, month, project_id, source, amount, note, is_auto, project:projects(name)")
    .is("deleted_at", null)
    .gte("month", `${fromMonth}-01`)
    .order("month", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Biaya pemasaran gagal dimuat: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    month: row.month.slice(0, 7),
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    source: row.source,
    amount: row.amount,
    note: row.note,
    isAuto: row.is_auto,
  }));
}

export async function listReportProjects(): Promise<{ id: string; name: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .is("deleted_at", null)
    .order("sort_order");
  return data ?? [];
}
