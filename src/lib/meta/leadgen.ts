import "server-only";
import { META_LEADGEN, META_WORKER_PATH } from "@/config/meta";
import { env } from "@/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import {
  graphLeadSchema,
  leadPlatformSource,
  mapLeadFields,
  type GraphLead,
  type LeadgenItem,
} from "./leadgen-parse";

export function metaLeadAdsEnabled(): boolean {
  return Boolean(
    env.META_APP_SECRET && env.META_WEBHOOK_VERIFY_TOKEN && env.META_PAGE_ACCESS_TOKEN,
  );
}

export async function receiveMetaLeads(items: LeadgenItem[]): Promise<number> {
  if (items.length === 0) return 0;
  const { data, error } = await createSupabaseAdminClient().rpc("meta_leadgen_receive", {
    p_items: items as unknown as Json,
  });
  if (error) throw new Error(`Lead iklan gagal disimpan: ${error.message}`);
  return data;
}

class GraphError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
  }
}

async function graphGet(path: string, fields: string): Promise<unknown> {
  const url = new URL(
    `${env.META_GRAPH_URL.replace(/\/$/, "")}/${env.META_GRAPH_VERSION}/${encodeURIComponent(path)}`,
  );
  url.searchParams.set("fields", fields);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${env.META_PAGE_ACCESS_TOKEN ?? ""}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new GraphError(error instanceof Error ? error.message : "Jaringan ke Meta gagal.", false);
  }
  const json = (await response.json().catch(() => null)) as {
    error?: { message?: unknown; code?: unknown };
  } | null;
  if (!response.ok) {
    const message =
      typeof json?.error?.message === "string"
        ? json.error.message
        : `Meta menjawab status ${String(response.status)}.`;
    throw new GraphError(message.slice(0, 500), json?.error?.code === 100);
  }
  return json;
}

async function fetchLead(leadgenId: string): Promise<GraphLead> {
  const parsed = graphLeadSchema.safeParse(await graphGet(leadgenId, META_LEADGEN.fields));
  if (!parsed.success) throw new GraphError("Isi lead dari Meta tidak dikenali.", true);
  return parsed.data;
}

async function formName(formId: string): Promise<string | null> {
  const { data } = await createSupabaseAdminClient()
    .from("meta_lead_forms")
    .select("name")
    .eq("form_id", formId)
    .maybeSingle();
  if (data?.name) return data.name;
  const json = (await graphGet(formId, "name").catch(() => null)) as { name?: unknown } | null;
  return typeof json?.name === "string" ? json.name : null;
}

function metaTime(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export interface MetaLeadsResult {
  created: number;
  failed: number;
}

export async function processMetaLeads(
  onNewLead?: (leadId: string) => Promise<void>,
): Promise<MetaLeadsResult> {
  const result: MetaLeadsResult = { created: 0, failed: 0 };
  if (!metaLeadAdsEnabled()) return result;
  const admin = createSupabaseAdminClient();
  const workerUrl = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${META_WORKER_PATH}`;
  const { data: events, error } = await admin.rpc("meta_leadgen_claim", {
    p_limit: META_LEADGEN.batchSize,
    p_worker_url: workerUrl,
  });
  if (error) throw new Error(`Antrean lead iklan gagal dibaca: ${error.message}`);

  for (const event of events) {
    const fail = async (message: string, permanent: boolean) => {
      result.failed++;
      await admin.rpc("meta_leadgen_fail", {
        p_event: event.id,
        p_error: message,
        p_permanent: permanent,
      });
    };
    try {
      const lead = await fetchLead(event.leadgen_id);
      const mapped = mapLeadFields(lead.field_data);
      if (!mapped.phone) {
        await fail(
          mapped.rawPhone ? "Nomor HP dari Meta tidak valid." : "Form iklan tidak berisi nomor HP.",
          true,
        );
        continue;
      }
      const formId = lead.form_id ?? event.form_id;
      const { data: rows, error: ingestError } = await admin.rpc("ingest_meta_lead", {
        p_event: event.id,
        p_full_name: mapped.fullName ?? "",
        p_phone: mapped.phone,
        p_email: mapped.email ?? "",
        p_form_id: formId ?? "",
        p_form_name: formId ? ((await formName(formId)) ?? "") : "",
        p_note: mapped.note ?? "",
      });
      const row = rows?.[0];
      if (ingestError || !row) {
        await fail(`Lead gagal disimpan: ${ingestError?.message ?? "tanpa data"}`, false);
        continue;
      }
      if (row.already) continue;
      await admin.from("utm_touchpoints").insert({
        lead_id: row.lead_id,
        utm_source: leadPlatformSource(lead.platform),
        utm_medium: lead.is_organic ? "lead_ads_organik" : "lead_ads",
        utm_campaign: lead.campaign_id ?? null,
        utm_content: lead.ad_id ?? event.ad_id ?? null,
        utm_term: lead.adset_id ?? null,
        occurred_at: metaTime(lead.created_time),
      });
      result.created++;
      if (row.is_new && onNewLead) await onNewLead(row.lead_id);
    } catch (error) {
      const permanent = error instanceof GraphError && error.permanent;
      await fail(
        error instanceof Error ? error.message : "Lead gagal diambil dari Meta.",
        permanent,
      );
    }
  }
  return result;
}
