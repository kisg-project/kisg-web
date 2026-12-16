import "server-only";
import { META_SYNC_LIST_LIMIT } from "@/config/meta";
import { metaLeadAdsEnabled, metaServerEnabled, metaSpendEnabled } from "@/lib/meta";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { metaEventStatus, metaLeadgenStatus } from "./utils";

export function metaSyncAvailable(): boolean {
  return metaServerEnabled() || metaLeadAdsEnabled() || metaSpendEnabled();
}

export interface MetaSyncEvent {
  id: string;
  name: string;
  eventId: string;
  source: string;
  status: ReturnType<typeof metaEventStatus>;
  attempts: number;
  eventTime: string;
  sentAt: string | null;
  error: string | null;
  leadId: string | null;
  leadName: string | null;
}

export interface MetaSyncLead {
  id: string;
  leadgenId: string;
  status: ReturnType<typeof metaLeadgenStatus>;
  attempts: number;
  createdAt: string;
  error: string | null;
  formName: string | null;
  leadId: string | null;
  leadName: string | null;
}

export interface MetaSyncForm {
  formId: string;
  name: string | null;
  projectId: string | null;
  createdAt: string;
}

export interface MetaSync {
  capi: boolean;
  leadAds: boolean;
  counts: {
    pending: number;
    sentWeek: number;
    failed: number;
    leadsMonth: number;
    leadsFailed: number;
  };
  failedEvents: MetaSyncEvent[];
  events: MetaSyncEvent[];
  leads: MetaSyncLead[];
  forms: MetaSyncForm[];
  projects: { id: string; name: string }[];
}

const EVENT_COLUMNS =
  "id, event_name, event_id, action_source, status, attempts, event_time, sent_at, last_error, lead_id, lead:leads(full_name)";

type EventRow = {
  id: string;
  event_name: string;
  event_id: string;
  action_source: string;
  status: string;
  attempts: number;
  event_time: string;
  sent_at: string | null;
  last_error: string | null;
  lead_id: string | null;
  lead: { full_name: string } | null;
};

function toEvent(row: EventRow): MetaSyncEvent {
  return {
    id: row.id,
    name: row.event_name,
    eventId: row.event_id,
    source: row.action_source,
    status: metaEventStatus(row.status),
    attempts: row.attempts,
    eventTime: row.event_time,
    sentAt: row.sent_at,
    error: row.last_error,
    leadId: row.lead_id,
    leadName: row.lead?.full_name ?? null,
  };
}

export async function getMetaSync(): Promise<MetaSync> {
  const supabase = await createSupabaseServerClient();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const count = { count: "exact" as const, head: true };
  const [
    pending,
    sentWeek,
    failed,
    leadsMonth,
    leadsFailed,
    failedRows,
    eventRows,
    leadRows,
    formRows,
    projectRows,
  ] = await Promise.all([
    supabase.from("meta_event_outbox").select("id", count).eq("status", "menunggu"),
    supabase
      .from("meta_event_outbox")
      .select("id", count)
      .eq("status", "terkirim")
      .gte("sent_at", weekAgo),
    supabase.from("meta_event_outbox").select("id", count).eq("status", "gagal"),
    supabase
      .from("meta_leadgen_events")
      .select("id", count)
      .eq("status", "selesai")
      .gte("created_at", monthAgo),
    supabase.from("meta_leadgen_events").select("id", count).eq("status", "gagal"),
    supabase
      .from("meta_event_outbox")
      .select(EVENT_COLUMNS)
      .eq("status", "gagal")
      .order("created_at", { ascending: false })
      .limit(META_SYNC_LIST_LIMIT),
    supabase
      .from("meta_event_outbox")
      .select(EVENT_COLUMNS)
      .neq("status", "gagal")
      .order("created_at", { ascending: false })
      .limit(META_SYNC_LIST_LIMIT),
    supabase
      .from("meta_leadgen_events")
      .select(
        "id, leadgen_id, status, attempts, created_at, last_error, form_id, lead_id, lead:leads(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(META_SYNC_LIST_LIMIT),
    supabase
      .from("meta_lead_forms")
      .select("form_id, name, project_id, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("projects").select("id, name").is("deleted_at", null).order("sort_order"),
  ]);
  for (const result of [
    pending,
    sentWeek,
    failed,
    leadsMonth,
    leadsFailed,
    failedRows,
    eventRows,
    leadRows,
    formRows,
  ]) {
    if (result.error) throw new Error(`Status sinkron Meta gagal dimuat: ${result.error.message}`);
  }
  const forms = (formRows.data ?? []).map((row) => ({
    formId: row.form_id,
    name: row.name,
    projectId: row.project_id,
    createdAt: row.created_at,
  }));
  const formName = new Map(forms.map((form) => [form.formId, form.name]));
  return {
    capi: metaServerEnabled(),
    leadAds: metaLeadAdsEnabled(),
    counts: {
      pending: pending.count ?? 0,
      sentWeek: sentWeek.count ?? 0,
      failed: failed.count ?? 0,
      leadsMonth: leadsMonth.count ?? 0,
      leadsFailed: leadsFailed.count ?? 0,
    },
    failedEvents: (failedRows.data ?? []).map(toEvent),
    events: (eventRows.data ?? []).map(toEvent),
    leads: (leadRows.data ?? []).map((row) => ({
      id: row.id,
      leadgenId: row.leadgen_id,
      status: metaLeadgenStatus(row.status),
      attempts: row.attempts,
      createdAt: row.created_at,
      error: row.last_error,
      formName: row.form_id ? (formName.get(row.form_id) ?? null) : null,
      leadId: row.lead_id,
      leadName: row.lead?.full_name ?? null,
    })),
    forms,
    projects: projectRows.data ?? [],
  };
}

export interface MetaCampaignItem {
  campaignId: string;
  name: string;
  projectId: string | null;
  spendThisMonth: number;
  spendLastMonth: number;
}

export interface MetaCampaigns {
  enabled: boolean;
  syncedAt: string | null;
  error: string | null;
  campaigns: MetaCampaignItem[];
}

export async function getMetaCampaigns(
  thisMonth: string,
  lastMonth: string,
): Promise<MetaCampaigns> {
  if (!metaSpendEnabled()) return { enabled: false, syncedAt: null, error: null, campaigns: [] };
  const supabase = await createSupabaseServerClient();
  const [status, campaigns, spends] = await Promise.all([
    supabase.rpc("meta_spend_status"),
    supabase.from("meta_campaigns").select("campaign_id, name, project_id").order("name"),
    supabase
      .from("meta_campaign_spends")
      .select("campaign_id, month, spend")
      .in("month", [thisMonth, lastMonth]),
  ]);
  for (const result of [status, campaigns, spends]) {
    if (result.error) throw new Error(`Kampanye Meta gagal dimuat: ${result.error.message}`);
  }
  const spendOf = (id: string, month: string) =>
    (spends.data ?? []).find((row) => row.campaign_id === id && row.month === month)?.spend ?? 0;
  const items = (campaigns.data ?? []).map((row) => ({
    campaignId: row.campaign_id,
    name: row.name,
    projectId: row.project_id,
    spendThisMonth: spendOf(row.campaign_id, thisMonth),
    spendLastMonth: spendOf(row.campaign_id, lastMonth),
  }));
  items.sort((a, b) => b.spendThisMonth + b.spendLastMonth - (a.spendThisMonth + a.spendLastMonth));
  const state = status.data?.[0];
  return {
    enabled: true,
    syncedAt: state?.synced_at ?? null,
    error: state?.last_error ?? null,
    campaigns: items,
  };
}
