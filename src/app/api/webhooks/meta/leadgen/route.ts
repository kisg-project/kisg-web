import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { META_LEADGEN } from "@/config/meta";
import { env } from "@/env";
import { notifyLeadEntry } from "@/features/crm/server";
import {
  metaLeadAdsEnabled,
  parseLeadgenWebhook,
  processMetaLeads,
  receiveMetaLeads,
  validSignature,
} from "@/lib/meta";
import { clientIp, hitRateLimit } from "@/lib/security/rate-limit";

export const maxDuration = 30;

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function GET(request: Request) {
  if (!metaLeadAdsEnabled()) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const challenge = params.get("hub.challenge") ?? "";
  const token = params.get("hub.verify_token") ?? "";
  if (
    params.get("hub.mode") !== "subscribe" ||
    !/^[\w-]{1,200}$/.test(challenge) ||
    !sameText(token, env.META_WEBHOOK_VERIFY_TOKEN ?? "")
  ) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function POST(request: Request) {
  if (!metaLeadAdsEnabled() || !env.META_APP_SECRET) return new Response(null, { status: 404 });
  if (
    !(await hitRateLimit(
      "meta-webhook",
      await clientIp(),
      60,
      META_LEADGEN.webhookRateLimitPerMinute,
    ))
  ) {
    return new Response(null, { status: 429 });
  }
  const raw = Buffer.from(await request.arrayBuffer());
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"), env.META_APP_SECRET)) {
    return new Response(null, { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const items = parseLeadgenWebhook(body);
  if (!items) return new Response(null, { status: 400 });
  try {
    await receiveMetaLeads(items);
  } catch (error) {
    console.error("Webhook lead iklan gagal disimpan", error);
    return new Response(null, { status: 500 });
  }
  if (items.length > 0) {
    after(async () => {
      try {
        await processMetaLeads(notifyLeadEntry);
      } catch (error) {
        console.error("Lead iklan gagal diproses", error);
      }
    });
  }
  return new Response("ok", { status: 200, headers: { "Content-Type": "text/plain" } });
}
