import "server-only";
import { z } from "zod";
import { env } from "@/env";
import { toJakartaDateString } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { GraphError, graphFetch, graphUrl } from "./graph";

const MAX_PAGES = 20;

function adsToken(): string | undefined {
  return env.META_ADS_ACCESS_TOKEN ?? env.META_ACCESS_TOKEN;
}

export function metaSpendEnabled(): boolean {
  return Boolean(env.META_AD_ACCOUNT_ID && adsToken());
}

const insightSchema = z.object({
  campaign_id: z.string(),
  campaign_name: z.string().optional(),
  spend: z.string().optional(),
  impressions: z.string().optional(),
  clicks: z.string().optional(),
  actions: z.array(z.object({ action_type: z.string(), value: z.string() })).optional(),
});
const pageSchema = z.object({
  data: z.array(insightSchema),
  paging: z.object({ next: z.string().optional() }).optional(),
});

export interface SpendRow {
  campaign_id: string;
  campaign_name: string;
  spend: string;
  impressions: string;
  clicks: string;
  leads: string;
}

export function spendMonths(now: Date): { month: string; since: string; until: string }[] {
  const today = toJakartaDateString(now);
  const [year, month] = today.split("-").map(Number) as [number, number];
  const current = `${String(year)}-${String(month).padStart(2, "0")}-01`;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const previous = `${String(prevYear)}-${String(prevMonth).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
  return [
    { month: current, since: current, until: today },
    {
      month: previous,
      since: previous,
      until: `${previous.slice(0, 8)}${String(lastDay).padStart(2, "0")}`,
    },
  ];
}

function sameGraphHost(next: string): URL | null {
  try {
    const url = new URL(next);
    return url.origin === new URL(env.META_GRAPH_URL).origin ? url : null;
  } catch {
    return null;
  }
}

async function fetchInsights(
  accountId: string,
  since: string,
  until: string,
  token: string,
): Promise<SpendRow[]> {
  let url: URL | null = graphUrl(`act_${accountId}/insights`, {
    level: "campaign",
    fields: "campaign_id,campaign_name,spend,impressions,clicks,actions",
    time_range: JSON.stringify({ since, until }),
    limit: "500",
  });
  const rows: SpendRow[] = [];
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const parsed = pageSchema.safeParse(await graphFetch(url, token));
    if (!parsed.success) throw new GraphError("Data biaya iklan dari Meta tidak dikenali.", true);
    for (const item of parsed.data.data) {
      rows.push({
        campaign_id: item.campaign_id,
        campaign_name: item.campaign_name ?? "",
        spend: item.spend ?? "0",
        impressions: item.impressions ?? "0",
        clicks: item.clicks ?? "0",
        leads: item.actions?.find((action) => action.action_type === "lead")?.value ?? "0",
      });
    }
    url = parsed.data.paging?.next ? sameGraphHost(parsed.data.paging.next) : null;
  }
  return rows;
}

export interface MetaSpendResult {
  synced: boolean;
  campaigns: number;
}

export async function syncMetaSpend(now = new Date()): Promise<MetaSpendResult> {
  const admin = createSupabaseAdminClient();
  const token = adsToken();
  if (!env.META_AD_ACCOUNT_ID || !token) {
    const { error } = await admin.rpc("meta_spend_disable");
    if (error) throw new Error(`Sinkron biaya iklan gagal dimatikan: ${error.message}`);
    return { synced: false, campaigns: 0 };
  }
  const { data: due, error: claimError } = await admin.rpc("meta_spend_claim");
  if (claimError) throw new Error(`Sinkron biaya iklan gagal dimulai: ${claimError.message}`);
  if (!due) return { synced: false, campaigns: 0 };
  try {
    return await pullSpend(admin, env.META_AD_ACCOUNT_ID, token, now);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sinkron biaya iklan gagal.";
    await admin.rpc("meta_spend_failed", { p_error: message });
    throw error;
  }
}

async function pullSpend(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  accountId: string,
  token: string,
  now: Date,
): Promise<MetaSpendResult> {
  const account = z
    .object({ currency: z.string() })
    .safeParse(await graphFetch(graphUrl(`act_${accountId}`, { fields: "currency" }), token));
  if (!account.success) throw new GraphError("Akun iklan Meta tidak dikenali.", true);
  if (account.data.currency !== "IDR") {
    throw new GraphError(
      `Mata uang akun iklan ${account.data.currency}, biaya hanya dicatat dalam rupiah.`,
      true,
    );
  }

  let campaigns = 0;
  for (const period of spendMonths(now)) {
    const rows = await fetchInsights(accountId, period.since, period.until, token);
    const { data, error } = await admin.rpc("meta_spend_apply", {
      p_month: period.month,
      p_rows: rows as unknown as Json,
    });
    if (error) throw new Error(`Biaya iklan gagal disimpan: ${error.message}`);
    campaigns += data;
  }
  return { synced: true, campaigns };
}
