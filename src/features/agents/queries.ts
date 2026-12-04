import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AgentKind } from "./schemas";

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
