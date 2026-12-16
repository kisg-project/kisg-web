import "server-only";
import { after } from "next/server";
import { META_OUTBOX, META_WORKER_PATH } from "@/config/meta";
import { env } from "@/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { metaServerEnabled, sendMetaEvents } from "./capi";
import { buildMetaEvent, type MetaEvent, type MetaEventInput } from "./event";

export async function enqueueMetaEvent(input: MetaEventInput): Promise<boolean> {
  if (!metaServerEnabled()) return false;
  const event = buildMetaEvent(input);
  const { error } = await createSupabaseAdminClient()
    .from("meta_event_outbox")
    .upsert(
      {
        event_name: event.event_name,
        event_id: event.event_id,
        event_time: input.time.toISOString(),
        action_source: event.action_source,
        lead_id: input.leadId ?? null,
        payload: event as unknown as NonNullable<Json>,
      },
      { onConflict: "event_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`Event Meta gagal diantrekan: ${error.message}`);
  return true;
}

export interface MetaFlushResult {
  sent: number;
  failed: number;
}

export async function flushMetaOutbox(): Promise<MetaFlushResult> {
  const result: MetaFlushResult = { sent: 0, failed: 0 };
  const admin = createSupabaseAdminClient();
  if (!metaServerEnabled()) {
    const { error } = await admin.rpc("meta_capi_disable");
    if (error) throw new Error(`Antrean Meta gagal dimatikan: ${error.message}`);
    return result;
  }
  const workerUrl = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${META_WORKER_PATH}`;
  for (let batch = 0; batch < META_OUTBOX.maxBatchesPerRun; batch++) {
    const { data: rows, error } = await admin.rpc("meta_outbox_claim", {
      p_limit: META_OUTBOX.batchSize,
      p_worker_url: workerUrl,
    });
    if (error) throw new Error(`Antrean Meta gagal dibaca: ${error.message}`);
    if (rows.length === 0) break;
    const ids = rows.map((row) => row.id);
    const sent = await sendMetaEvents(rows.map((row) => row.payload as unknown as MetaEvent));
    const { error: finishError } = await admin.rpc("meta_outbox_finish", {
      p_ids: ids,
      p_ok: sent.ok,
      p_error: sent.ok ? undefined : sent.error,
      p_response: (sent.response ?? undefined) as Json | undefined,
    });
    if (finishError) throw new Error(`Status antrean Meta gagal disimpan: ${finishError.message}`);
    if (sent.ok) result.sent += ids.length;
    else result.failed += ids.length;
    if (rows.length < META_OUTBOX.batchSize) break;
  }
  return result;
}

export function flushMetaOutboxLater(): void {
  if (!metaServerEnabled()) return;
  after(async () => {
    try {
      await flushMetaOutbox();
    } catch (error) {
      console.error("Antrean Meta gagal dikirim", error);
    }
  });
}
