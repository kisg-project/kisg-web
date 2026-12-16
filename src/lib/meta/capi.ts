import "server-only";
import { env } from "@/env";
import type { MetaEvent } from "./event";

export function metaServerEnabled(): boolean {
  return Boolean(env.META_DATASET_ID && env.META_ACCESS_TOKEN);
}

export type MetaSendResult =
  | { ok: true; response: Record<string, unknown> }
  | { ok: false; error: string; response: Record<string, unknown> | null };

function errorMessage(body: unknown, status: number): string {
  const error = (body as { error?: { message?: unknown } } | null)?.error;
  const message = typeof error?.message === "string" ? error.message : null;
  return (message ?? `Meta menjawab status ${String(status)}.`).slice(0, 500);
}

export async function sendMetaEvents(events: MetaEvent[]): Promise<MetaSendResult> {
  if (!env.META_DATASET_ID || !env.META_ACCESS_TOKEN) {
    return { ok: false, error: "Integrasi Meta belum diatur.", response: null };
  }
  const url = `${env.META_GRAPH_URL.replace(/\/$/, "")}/${env.META_GRAPH_VERSION}/${env.META_DATASET_ID}/events`;
  const body: Record<string, unknown> = { data: events, access_token: env.META_ACCESS_TOKEN };
  if (env.META_TEST_EVENT_CODE) body.test_event_code = env.META_TEST_EVENT_CODE;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok)
      return { ok: false, error: errorMessage(json, response.status), response: json };
    return { ok: true, response: json ?? {} };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Jaringan ke Meta gagal.";
    return { ok: false, error: message.slice(0, 500), response: null };
  }
}
