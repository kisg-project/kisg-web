import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  SalesCommissionRole,
  SalesCommissionStage,
  SalesCommissionStatus,
  SalesPayoutStatus,
} from "./schemas";

export interface SalesScheme {
  id: string;
  role: SalesCommissionRole;
  projectId: string | null;
  projectName: string | null;
  unitTypeId: string | null;
  unitTypeName: string | null;
  basis: "persen" | "nominal";
  rate: number | null;
  amount: number | null;
  firstShare: number;
  firstTriggerPercent: number;
  isActive: boolean;
  note: string | null;
}

export interface SalesPayout {
  id: string;
  stage: SalesCommissionStage;
  share: number;
  amount: number;
  status: SalesPayoutStatus;
  paidOn: string | null;
  transferRef: string | null;
  hasProof: boolean;
  cancelReason: string | null;
}

export interface SalesCommission {
  id: string;
  dealId: string;
  dealCode: string;
  unitCode: string;
  projectName: string;
  role: SalesCommissionRole;
  userId: string;
  userName: string;
  status: SalesCommissionStatus;
  basePrice: number | null;
  gross: number | null;
  firstTriggerPercent: number | null;
  schemeLabel: string | null;
  createdAt: string;
  payouts: SalesPayout[];
}

const STAGE_ORDER: Record<SalesCommissionStage, number> = { uang_muka: 0, akad: 1 };

export async function listSalesSchemes(): Promise<SalesScheme[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sales_commission_schemes")
    .select(
      "id, role, project_id, unit_type_id, basis, rate, amount, first_share, first_trigger_percent, is_active, note, project:projects(name), unit_type:unit_types(name)",
    )
    .order("is_active", { ascending: false })
    .order("role")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat skema komisi tim: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    role: row.role,
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    unitTypeId: row.unit_type_id,
    unitTypeName: row.unit_type?.name ?? null,
    basis: row.basis,
    rate: row.rate,
    amount: row.amount,
    firstShare: row.first_share,
    firstTriggerPercent: row.first_trigger_percent,
    isActive: row.is_active,
    note: row.note,
  }));
}

export async function listSalesCommissions(): Promise<SalesCommission[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sales_commissions")
    .select(
      "id, deal_id, role, user_id, status, base_price, gross, first_trigger_percent, scheme_label, created_at, deal:deals!inner(code, unit:units(code), project:projects(name)), payouts:sales_commission_payouts(id, stage, share, amount, status, paid_on, transfer_ref, proof_path, cancel_reason)",
    )
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(`Gagal memuat komisi tim: ${error.message}`);
  const { data: people } = await supabase.rpc("sales_commission_people", {
    p_users: [...new Set(data.map((row) => row.user_id))],
  });
  const names = new Map((people ?? []).map((person) => [person.id, person.full_name]));
  return data.map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal.code,
    unitCode: row.deal.unit.code,
    projectName: row.deal.project.name,
    role: row.role,
    userId: row.user_id,
    userName: names.get(row.user_id) ?? "Karyawan",
    status: row.status,
    basePrice: row.base_price,
    gross: row.gross,
    firstTriggerPercent: row.first_trigger_percent,
    schemeLabel: row.scheme_label,
    createdAt: row.created_at,
    payouts: row.payouts
      .map((payout) => ({
        id: payout.id,
        stage: payout.stage,
        share: payout.share,
        amount: payout.amount,
        status: payout.status,
        paidOn: payout.paid_on,
        transferRef: payout.transfer_ref,
        hasProof: Boolean(payout.proof_path),
        cancelReason: payout.cancel_reason,
      }))
      .sort((a, b) => STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage]),
  }));
}

export async function listSalesSchemeTargets() {
  const supabase = await createSupabaseServerClient();
  const [projects, types] = await Promise.all([
    supabase.from("projects").select("id, name").is("deleted_at", null).order("sort_order"),
    supabase.from("unit_types").select("id, project_id, name").order("name"),
  ]);
  return {
    projects: (projects.data ?? []).map((row) => ({ id: row.id, name: row.name })),
    types: (types.data ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      name: row.name,
    })),
  };
}

export async function salesCommissionProofUrl(payoutId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_commission_payouts")
    .select("proof_path")
    .eq("id", payoutId)
    .maybeSingle();
  if (!data?.proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.proof_path, 60);
  return signed?.signedUrl ?? null;
}
