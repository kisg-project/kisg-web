import "server-only";
import { DEFAULT_SLA_MINUTES, type DistributionStatus } from "@/config/crm";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AgendaItem,
  DistributionRow,
  LeadDetail,
  LeadSummary,
  LeadTimelineItem,
  MarketingChoice,
  WaTemplate,
} from "./types";

const SUMMARY_COLUMNS =
  "id, full_name, phone, source_kind, stage, temperature, tags, owner_id, sla_due_at, first_response_at, created_at, last_activity_at, project:projects(name)";

interface SummaryRow {
  id: string;
  full_name: string;
  phone: string;
  source_kind: LeadSummary["source"];
  stage: LeadSummary["stage"];
  temperature: LeadSummary["temperature"];
  tags: string[];
  owner_id: string | null;
  sla_due_at: string | null;
  first_response_at: string | null;
  created_at: string;
  last_activity_at: string;
  project: { name: string } | null;
}

async function namesOf(ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const { data } = await createSupabaseAdminClient()
    .from("profiles")
    .select("id, full_name")
    .in("id", unique);
  return new Map((data ?? []).map((row) => [row.id, row.full_name || "Tanpa nama"]));
}

function toSummary(row: SummaryRow, names: Map<string, string>): LeadSummary {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    projectName: row.project?.name ?? null,
    source: row.source_kind,
    stage: row.stage,
    temperature: row.temperature,
    tags: row.tags,
    ownerId: row.owner_id,
    ownerName: row.owner_id ? (names.get(row.owner_id) ?? null) : null,
    slaDueAt: row.sla_due_at,
    firstResponseAt: row.first_response_at,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
  };
}

export async function listLeads(limit = 300): Promise<LeadSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("leads")
    .select(SUMMARY_COLUMNS)
    .is("merged_into_id", null)
    .order("created_at", { ascending: false })
    .limit(limit)
    .overrideTypes<SummaryRow[], { merge: false }>();
  if (error) throw new Error(`Lead gagal dimuat: ${error.message}`);
  const names = await namesOf(data.map((row) => row.owner_id));
  return data.map((row) => toSummary(row, names));
}

interface DetailRow extends SummaryRow {
  email: string | null;
  source_detail: string | null;
  note: string | null;
  lost_reason: string | null;
  lost_reason_code: LeadDetail["lostReasonCode"];
}

export async function getLead(id: string): Promise<LeadDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: row, error } = await supabase
    .from("leads")
    .select(`${SUMMARY_COLUMNS}, email, source_detail, note, lost_reason, lost_reason_code`)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<DetailRow, { merge: false }>();
  if (error) throw new Error(`Lead gagal dimuat: ${error.message}`);
  if (!row) return null;

  const [{ data: appointments }, { data: tasks }, { data: activities }, { data: assignments }] =
    await Promise.all([
      supabase
        .from("lead_appointments")
        .select("id, lead_id, kind, starts_at, location, note, status, outcome")
        .eq("lead_id", id)
        .order("starts_at", { ascending: false })
        .limit(50),
      supabase
        .from("lead_tasks")
        .select("id, lead_id, title, due_at, done_at")
        .eq("lead_id", id)
        .order("due_at")
        .limit(50),
      supabase
        .from("lead_activities")
        .select("id, type, body, occurred_at, actor_id")
        .eq("lead_id", id)
        .order("occurred_at", { ascending: false })
        .limit(100),
      supabase
        .from("lead_assignments")
        .select("id, reason, created_at, actor_id, to_user_id")
        .eq("lead_id", id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
  const names = await namesOf([
    row.owner_id,
    ...(activities ?? []).map((item) => item.actor_id),
    ...(assignments ?? []).flatMap((item) => [item.actor_id, item.to_user_id]),
  ]);
  const nameOf = (userId: string | null) => (userId ? (names.get(userId) ?? null) : null);

  const timeline: LeadTimelineItem[] = [
    ...(activities ?? []).map((item) => ({
      id: item.id,
      at: item.occurred_at,
      actorName: nameOf(item.actor_id),
      kind: "aktivitas" as const,
      activityType: item.type,
      body: item.body,
    })),
    ...(assignments ?? []).map((item) => ({
      id: item.id,
      at: item.created_at,
      actorName: nameOf(item.actor_id),
      kind: "pembagian" as const,
      reason: item.reason,
      toName: nameOf(item.to_user_id),
      body: null,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    ...toSummary(row, names),
    email: row.email,
    sourceDetail: row.source_detail,
    note: row.note,
    lostReason: row.lost_reason,
    lostReasonCode: row.lost_reason_code,
    timeline,
    appointments: (appointments ?? []).map((item) => ({
      id: item.id,
      leadId: item.lead_id,
      kind: item.kind,
      startsAt: item.starts_at,
      location: item.location,
      note: item.note,
      status: item.status,
      outcome: item.outcome,
    })),
    tasks: (tasks ?? []).map((item) => ({
      id: item.id,
      leadId: item.lead_id,
      title: item.title,
      dueAt: item.due_at,
      doneAt: item.done_at,
    })),
  };
}

export async function listMyAgenda(userId: string, days = 7): Promise<AgendaItem[]> {
  const supabase = await createSupabaseServerClient();
  const now = Date.now();
  const until = new Date(now + days * 86_400_000).toISOString();
  const [appointments, tasks] = await Promise.all([
    supabase
      .from("lead_appointments")
      .select(
        "id, lead_id, kind, starts_at, location, lead:leads!lead_appointments_lead_id_fkey(full_name)",
      )
      .eq("assigned_to", userId)
      .eq("status", "terjadwal")
      .lte("starts_at", until)
      .gte("starts_at", new Date(Date.now() - 6 * 3_600_000).toISOString())
      .order("starts_at")
      .limit(30),
    supabase
      .from("lead_tasks")
      .select("id, lead_id, title, due_at, lead:leads!lead_tasks_lead_id_fkey(full_name)")
      .eq("assigned_to", userId)
      .is("done_at", null)
      .lte("due_at", until)
      .order("due_at")
      .limit(30),
  ]);
  return [
    ...(appointments.data ?? []).map((item) => ({
      id: item.id,
      leadId: item.lead_id,
      leadName: item.lead.full_name,
      kind: "jadwal" as const,
      title: item.kind === "survei" ? "Survei lokasi" : "Janji temu",
      at: item.starts_at,
      location: item.location,
      overdue: false,
    })),
    ...(tasks.data ?? []).map((item) => ({
      id: item.id,
      leadId: item.lead_id,
      leadName: item.lead.full_name,
      kind: "tugas" as const,
      title: item.title,
      at: item.due_at,
      location: null,
      overdue: Date.parse(item.due_at) < now,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

export async function listAssignableMarketing(): Promise<MarketingChoice[]> {
  const admin = createSupabaseAdminClient();
  const { data: roles } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["marketing", "marketing_manager"]);
  const ids = [...new Set((roles ?? []).map((row) => row.user_id))];
  if (ids.length === 0) return [];
  const { data: people } = await admin
    .from("profiles")
    .select("id, full_name")
    .in("id", ids)
    .eq("is_active", true)
    .is("deleted_at", null);
  return (people ?? [])
    .map((person) => ({ id: person.id, name: person.full_name || "Tanpa nama" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSlaMinutes(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("crm_settings").select("sla_minutes").maybeSingle();
  return data?.sla_minutes ?? DEFAULT_SLA_MINUTES;
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export async function listDistribution(): Promise<DistributionRow[]> {
  const admin = createSupabaseAdminClient();
  const today = todayWib();
  const { data: roles } = await admin.from("user_roles").select("user_id").eq("role", "marketing");
  const ids = [...new Set((roles ?? []).map((row) => row.user_id))];
  if (ids.length === 0) return [];
  const startOfDay = new Date(`${today}T00:00:00+07:00`).toISOString();
  const [people, settings, attendance, away, assigned, teams] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name")
      .in("id", ids)
      .eq("is_active", true)
      .is("deleted_at", null),
    admin
      .from("crm_marketing_settings")
      .select("user_id, accepts_leads, weight, daily_quota")
      .in("user_id", ids),
    admin
      .from("attendance_records")
      .select("user_id, clock_out_at")
      .in("user_id", ids)
      .eq("work_date", today),
    admin
      .from("approval_delegations")
      .select("user_id, ends_on")
      .in("user_id", ids)
      .lte("starts_on", today)
      .gte("ends_on", today),
    admin
      .from("lead_assignments")
      .select("to_user_id")
      .in("to_user_id", ids)
      .eq("reason", "giliran")
      .gte("created_at", startOfDay),
    admin.from("team_members").select("user_id, receives_leads").in("user_id", ids),
  ]);
  if (people.error) throw new Error(`Pembagian lead gagal dimuat: ${people.error.message}`);
  const settingOf = new Map((settings.data ?? []).map((row) => [row.user_id, row]));
  const recordOf = new Map((attendance.data ?? []).map((row) => [row.user_id, row]));
  const awayOf = new Map((away.data ?? []).map((row) => [row.user_id, row.ends_on]));
  const blockedByTeam = new Set(
    (teams.data ?? []).filter((row) => !row.receives_leads).map((row) => row.user_id),
  );
  const countOf = new Map<string, number>();
  for (const row of assigned.data ?? []) {
    if (row.to_user_id) countOf.set(row.to_user_id, (countOf.get(row.to_user_id) ?? 0) + 1);
  }
  return people.data
    .map((person): DistributionRow => {
      const setting = settingOf.get(person.id);
      const acceptsLeads = (setting?.accepts_leads ?? true) && !blockedByTeam.has(person.id);
      const dailyQuota = setting?.daily_quota ?? null;
      const todayCount = countOf.get(person.id) ?? 0;
      const record = recordOf.get(person.id);
      const awayUntil = awayOf.get(person.id) ?? null;
      const status: DistributionStatus = awayUntil
        ? "tidak_di_kantor"
        : !acceptsLeads
          ? "tidak_menerima"
          : dailyQuota !== null && todayCount >= dailyQuota
            ? "kuota_penuh"
            : !record
              ? "belum_clock_in"
              : record.clock_out_at
                ? "sudah_pulang"
                : "bertugas";
      return {
        id: person.id,
        name: person.full_name || "Tanpa nama",
        acceptsLeads,
        weight: setting?.weight ?? 1,
        dailyQuota,
        todayCount,
        status,
        awayUntil,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMyAvailability(userId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("crm_marketing_settings")
    .select("accepts_leads")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.accepts_leads ?? true;
}

export async function listWaTemplates(): Promise<WaTemplate[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("wa_templates")
    .select("id, stage, title, body, sort_order")
    .is("deleted_at", null)
    .order("sort_order")
    .order("title");
  if (error) throw new Error(`Template WhatsApp gagal dimuat: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    stage: row.stage,
    title: row.title,
    body: row.body,
    sortOrder: row.sort_order,
  }));
}

export interface DuplicateLead {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  stage: LeadSummary["stage"];
  reason: "email" | "nama";
  createdAt: string;
}

export async function listDuplicates(leadId: string): Promise<DuplicateLead[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("lead_duplicates", { p_lead: leadId });
  return (data ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    stage: row.stage,
    reason: row.reason === "email" ? "email" : "nama",
    createdAt: row.created_at,
  }));
}

export interface LeadMerge {
  id: string;
  fullName: string;
  phone: string;
  mergedByName: string | null;
  createdAt: string;
}

export async function listMerges(leadId: string): Promise<LeadMerge[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("lead_merges")
    .select("id, snapshot, created_at, merged_by")
    .eq("primary_id", leadId)
    .order("created_at", { ascending: false });
  const rows = data ?? [];
  const names = await namesOf(rows.map((row) => row.merged_by));
  return rows.map((row) => {
    const snapshot = row.snapshot as { full_name?: string; phone?: string } | null;
    return {
      id: row.id,
      fullName: snapshot?.full_name ?? "Lead",
      phone: snapshot?.phone ?? "",
      mergedByName: row.merged_by ? (names.get(row.merged_by) ?? null) : null,
      createdAt: row.created_at,
    };
  });
}

export async function mergedTarget(leadId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("leads")
    .select("merged_into_id")
    .eq("id", leadId)
    .maybeSingle();
  return data?.merged_into_id ?? null;
}
