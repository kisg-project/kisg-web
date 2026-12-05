import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import type {
  AgentKind,
  ClaimStatus,
  CommissionBasis,
  CommissionStage,
  CommissionStatus,
  PayoutStatus,
} from "./schemas";

export type AgentAccountStatus = "belum_diundang" | "menunggu_aktivasi" | "aktif" | "nonaktif";

export interface AgentFinance {
  nik: string | null;
  npwp: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
}

export interface AgentRecord {
  id: string;
  code: string;
  kind: AgentKind;
  name: string;
  officeName: string | null;
  phone: string;
  email: string;
  address: string | null;
  isActive: boolean;
  agreementNumber: string | null;
  agreementStart: string | null;
  agreementEnd: string | null;
  hasAgreement: boolean;
  note: string | null;
  finance: AgentFinance;
  account: AgentAccountStatus;
  createdAt: string;
}

export interface AgentSettings {
  enabled: boolean;
  claimDays: number;
}

export interface AgentAdmin {
  settings: AgentSettings;
  agents: AgentRecord[];
  summary: { total: number; active: number; pendingInvite: number; agreementEnding: number };
}

const AGENT_COLUMNS =
  "id, code, kind, name, office_name, phone, email, address, is_active, agreement_number, agreement_start, agreement_end, agreement_path, note, created_at, user_id, agent_finance(nik, npwp, bank_name, account_number, account_name), profile:profiles!agents_user_id_fkey(activated_at, is_active)";

type AgentRow = {
  id: string;
  code: string;
  kind: AgentKind;
  name: string;
  office_name: string | null;
  phone: string;
  email: string;
  address: string | null;
  is_active: boolean;
  agreement_number: string | null;
  agreement_start: string | null;
  agreement_end: string | null;
  agreement_path: string | null;
  note: string | null;
  created_at: string;
  user_id: string | null;
  agent_finance: {
    nik: string | null;
    npwp: string | null;
    bank_name: string | null;
    account_number: string | null;
    account_name: string | null;
  } | null;
  profile: { activated_at: string | null; is_active: boolean } | null;
};

function accountStatus(row: AgentRow): AgentAccountStatus {
  if (!row.is_active || (row.profile && !row.profile.is_active)) return "nonaktif";
  if (!row.user_id) return "belum_diundang";
  return row.profile?.activated_at ? "aktif" : "menunggu_aktivasi";
}

function toRecord(row: AgentRow): AgentRecord {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    name: row.name,
    officeName: row.office_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    isActive: row.is_active,
    agreementNumber: row.agreement_number,
    agreementStart: row.agreement_start,
    agreementEnd: row.agreement_end,
    hasAgreement: Boolean(row.agreement_path),
    note: row.note,
    finance: {
      nik: row.agent_finance?.nik ?? null,
      npwp: row.agent_finance?.npwp ?? null,
      bankName: row.agent_finance?.bank_name ?? null,
      accountNumber: row.agent_finance?.account_number ?? null,
      accountName: row.agent_finance?.account_name ?? null,
    },
    account: accountStatus(row),
    createdAt: row.created_at,
  };
}

export async function getAgentSettings(): Promise<AgentSettings> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agent_settings")
    .select("enabled, claim_days")
    .eq("id", true)
    .maybeSingle();
  return { enabled: data?.enabled ?? false, claimDays: data?.claim_days ?? 30 };
}

export async function getAgentAdmin(today: string): Promise<AgentAdmin> {
  const supabase = await createSupabaseServerClient();
  const [settings, { data, error }] = await Promise.all([
    getAgentSettings(),
    supabase
      .from("agents")
      .select(AGENT_COLUMNS)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);
  if (error) throw new Error(`Gagal memuat agen: ${error.message}`);
  const agents = data.map(toRecord);
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + 30);
  const soon = limit.toISOString().slice(0, 10);
  return {
    settings,
    agents,
    summary: {
      total: agents.length,
      active: agents.filter((agent) => agent.account === "aktif").length,
      pendingInvite: agents.filter((agent) => agent.account === "menunggu_aktivasi").length,
      agreementEnding: agents.filter(
        (agent) =>
          agent.isActive &&
          agent.agreementEnd !== null &&
          agent.agreementEnd >= today &&
          agent.agreementEnd <= soon,
      ).length,
    },
  };
}

export interface AgentUser {
  userId: string;
  email: string;
  fullName: string;
  phone: string | null;
  activated: boolean;
  needsPassword: boolean;
  agent: AgentRecord;
}

export const requireAgentUser = cache(
  async (options?: { allowIncomplete?: boolean }): Promise<AgentUser> => {
    await connection();
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims.sub;
    if (!userId) redirect("/agen/login");
    const { data: enabled } = await supabase.rpc("agent_portal_enabled");
    if (!enabled) notFound();
    const { roles, profile } = await loadAccountRoles(supabase, userId);
    if (!profile) redirect("/agen/login?error=nonaktif");
    if (!roles.includes("agen")) redirect("/agen/ditolak");
    const { data: row } = await supabase
      .from("agents")
      .select(AGENT_COLUMNS)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!row?.is_active) redirect("/agen/login?error=nonaktif");
    const activated = Boolean(profile.activatedAt) && !profile.needsPassword;
    if (!activated && !options?.allowIncomplete) redirect("/agen/aktivasi");
    return {
      userId,
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone,
      activated,
      needsPassword: profile.needsPassword,
      agent: toRecord(row),
    };
  },
);

export async function agreementPathFor(agentId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agents")
    .select("agreement_path")
    .eq("id", agentId)
    .is("deleted_at", null)
    .maybeSingle();
  return data?.agreement_path ?? null;
}

export interface AgentClaim {
  id: string;
  leadId: string;
  fullName: string;
  phone: string;
  projectName: string | null;
  stage: Database["public"]["Enums"]["lead_stage"];
  status: ClaimStatus;
  expiresAt: string;
  closedAt: string | null;
  cancelReason: string | null;
  marketingName: string | null;
  createdAt: string;
}

export async function listMyClaims(): Promise<AgentClaim[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_agent_claims");
  if (error) throw new Error(`Gagal memuat konsumen: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    leadId: row.lead_id,
    fullName: row.full_name,
    phone: row.phone,
    projectName: row.project_name,
    stage: row.stage,
    status: row.status,
    expiresAt: row.expires_at,
    closedAt: row.closed_at,
    cancelReason: row.cancel_reason,
    marketingName: row.marketing_name,
    createdAt: row.created_at,
  }));
}

export interface AgentUnit {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  code: string;
  cluster: string | null;
  typeName: string | null;
  landArea: number | null;
  buildingArea: number | null;
  position: Database["public"]["Enums"]["unit_position"];
  facing: string | null;
  price: number | null;
}

export async function listAvailableUnits(projectId?: string): Promise<AgentUnit[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(
    "agent_available_units",
    projectId ? { p_project: projectId } : {},
  );
  if (error) throw new Error(`Gagal memuat unit: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    projectSlug: row.project_slug,
    code: row.code,
    cluster: row.cluster,
    typeName: row.type_name,
    landArea: row.land_area,
    buildingArea: row.building_area,
    position: row.position,
    facing: row.facing,
    price: row.price,
  }));
}

export interface SellingProject {
  id: string;
  name: string;
  slug: string;
  city: string | null;
}

export async function listSellingProjects(): Promise<SellingProject[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name, slug, city")
    .eq("status", "tersedia")
    .eq("content_status", "terbit")
    .is("deleted_at", null)
    .order("sort_order");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    city: row.city,
  }));
}

export interface StaffClaim {
  id: string;
  status: ClaimStatus;
  expiresAt: string;
  closedAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  agentName: string;
  agentCode: string;
  officeName: string | null;
  leadId: string;
  leadName: string | null;
  leadStage: Database["public"]["Enums"]["lead_stage"] | null;
  marketingName: string | null;
}

export async function listAgentClaims(status?: ClaimStatus): Promise<StaffClaim[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("agent_claims")
    .select(
      "id, status, expires_at, closed_at, cancel_reason, created_at, lead_id, agent:agents(name, code, office_name)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat klaim agen: ${error.message}`);
  const { data: leads } = await supabase.rpc("agent_lead_names", {
    p_leads: data.map((row) => row.lead_id),
  });
  const byId = new Map((leads ?? []).map((lead) => [lead.id, lead]));
  return data.map((row) => {
    const lead = byId.get(row.lead_id);
    return {
      id: row.id,
      status: row.status,
      expiresAt: row.expires_at,
      closedAt: row.closed_at,
      cancelReason: row.cancel_reason,
      createdAt: row.created_at,
      agentName: row.agent.name,
      agentCode: row.agent.code,
      officeName: row.agent.office_name,
      leadId: row.lead_id,
      leadName: lead?.full_name ?? null,
      leadStage: lead?.stage ?? null,
      marketingName: lead?.marketing_name ?? null,
    };
  });
}

export async function claimForLead(leadId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agent_claims")
    .select("status, expires_at, agent:agents(name, code, office_name)")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    status: data.status,
    expiresAt: data.expires_at,
    agentName: data.agent.name,
    agentCode: data.agent.code,
    officeName: data.agent.office_name,
  };
}

export interface CommissionScheme {
  id: string;
  projectId: string | null;
  projectName: string | null;
  unitTypeId: string | null;
  unitTypeName: string | null;
  basis: CommissionBasis;
  rate: number | null;
  amount: number | null;
  bookingShare: number;
  isActive: boolean;
  note: string | null;
}

export async function listCommissionSchemes(): Promise<CommissionScheme[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("agent_commission_schemes")
    .select(
      "id, project_id, unit_type_id, basis, rate, amount, booking_share, is_active, note, project:projects(name), unit_type:unit_types(name)",
    )
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat skema komisi: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    unitTypeId: row.unit_type_id,
    unitTypeName: row.unit_type?.name ?? null,
    basis: row.basis,
    rate: row.rate,
    amount: row.amount,
    bookingShare: row.booking_share,
    isActive: row.is_active,
    note: row.note,
  }));
}

export async function listSchemeTargets() {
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

export async function getPphSettings() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agent_settings")
    .select(
      "pph_individual_rate, pph_individual_no_npwp_rate, pph_company_rate, pph_company_no_npwp_rate",
    )
    .eq("id", true)
    .maybeSingle();
  return {
    individual: data?.pph_individual_rate ?? 2.5,
    individualNoNpwp: data?.pph_individual_no_npwp_rate ?? 3,
    company: data?.pph_company_rate ?? 2,
    companyNoNpwp: data?.pph_company_no_npwp_rate ?? 4,
  };
}

export interface CommissionPayout {
  id: string;
  stage: CommissionStage;
  share: number;
  gross: number;
  pphRate: number;
  pph: number;
  net: number;
  status: PayoutStatus;
  paidOn: string | null;
  transferRef: string | null;
  hasProof: boolean;
}

export interface AgentCommission {
  id: string;
  claimId: string;
  agentId: string;
  agentName: string;
  agentCode: string;
  leadId: string;
  leadName: string | null;
  status: CommissionStatus;
  unitCode: string | null;
  salePrice: number | null;
  gross: number | null;
  schemeLabel: string | null;
  createdAt: string;
  payouts: CommissionPayout[];
}

const STAGE_ORDER: Record<CommissionStage, number> = { booking: 0, akad: 1 };

function schemeLabel(
  scheme: { basis: CommissionBasis; rate: number | null; amount: number | null } | null,
) {
  if (!scheme) return null;
  return scheme.basis === "persen"
    ? `${String(scheme.rate ?? 0).replace(".", ",")}% dari harga jual`
    : `Rp${new Intl.NumberFormat("id-ID").format(scheme.amount ?? 0)} per unit`;
}

const COMMISSION_COLUMNS =
  "id, claim_id, agent_id, lead_id, status, unit_code, sale_price, gross, created_at, agent:agents(name, code), scheme:agent_commission_schemes(basis, rate, amount), payouts:agent_commission_payouts(id, stage, share, gross, pph_rate, pph, net, status, paid_on, transfer_ref, proof_path)";

export async function listCommissions(): Promise<AgentCommission[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("agent_commissions")
    .select(COMMISSION_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(`Gagal memuat komisi: ${error.message}`);
  const { data: leads } = await supabase.rpc("agent_lead_names", {
    p_leads: data.map((row) => row.lead_id),
  });
  const names = new Map((leads ?? []).map((lead) => [lead.id, lead.full_name]));
  return data.map((row) => {
    return {
      id: row.id,
      claimId: row.claim_id,
      agentId: row.agent_id,
      agentName: row.agent.name,
      agentCode: row.agent.code,
      leadId: row.lead_id,
      leadName: names.get(row.lead_id) ?? null,
      status: row.status,
      unitCode: row.unit_code,
      salePrice: row.sale_price,
      gross: row.gross,
      schemeLabel: schemeLabel(row.scheme),
      createdAt: row.created_at,
      payouts: row.payouts
        .map((payout) => ({
          id: payout.id,
          stage: payout.stage,
          share: payout.share,
          gross: payout.gross,
          pphRate: payout.pph_rate,
          pph: payout.pph,
          net: payout.net,
          status: payout.status,
          paidOn: payout.paid_on,
          transferRef: payout.transfer_ref,
          hasProof: Boolean(payout.proof_path),
        }))
        .sort((a, b) => STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage]),
    };
  });
}

export async function listMyCommissions(): Promise<AgentCommission[]> {
  return listCommissions();
}

export interface AgentRanking {
  agentId: string;
  name: string;
  code: string;
  claims: number;
  closing: number;
  conversion: number;
  gross: number;
  paid: number;
}

export async function getAgentRanking(): Promise<AgentRanking[]> {
  const supabase = await createSupabaseServerClient();
  const [agents, claims, commissions] = await Promise.all([
    supabase.from("agents").select("id, name, code").is("deleted_at", null),
    supabase.from("agent_claims").select("agent_id, status"),
    listCommissions(),
  ]);
  return (agents.data ?? [])
    .map((agent) => {
      const own = (claims.data ?? []).filter((claim) => claim.agent_id === agent.id);
      const closing = own.filter((claim) => claim.status === "closing").length;
      const mine = commissions.filter(
        (item) => item.agentId === agent.id && item.status !== "batal",
      );
      return {
        agentId: agent.id,
        name: agent.name,
        code: agent.code,
        claims: own.length,
        closing,
        conversion: own.length > 0 ? Math.round((closing / own.length) * 100) : 0,
        gross: mine.reduce((sum, item) => sum + (item.gross ?? 0), 0),
        paid: mine.reduce(
          (sum, item) =>
            sum +
            item.payouts
              .filter((payout) => payout.status === "dibayar")
              .reduce((total, payout) => total + payout.net, 0),
          0,
        ),
      };
    })
    .filter((row) => row.claims > 0)
    .sort((a, b) => b.closing - a.closing || b.gross - a.gross || b.claims - a.claims);
}

export async function payoutProof(payoutId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agent_commission_payouts")
    .select("proof_path")
    .eq("id", payoutId)
    .maybeSingle();
  if (!data?.proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("agent-documents")
    .createSignedUrl(data.proof_path, 60);
  return signed?.signedUrl ?? null;
}
