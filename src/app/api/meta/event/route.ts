import { z } from "zod";
import { BROWSER_META_EVENTS, META_OUTBOX } from "@/config/meta";
import { env } from "@/env";
import {
  enqueueMetaEvent,
  flushMetaOutboxLater,
  metaConsentGiven,
  metaServerEnabled,
  metaVisitor,
} from "@/lib/meta";
import { clientIp, hitRateLimit } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  name: z.enum(BROWSER_META_EVENTS),
  eventId: z.uuid(),
  url: z.url().max(1000),
  fbclid: z.string().max(500).optional(),
  contentIds: z.array(z.string().min(1).max(120)).max(10).optional(),
  contentName: z.string().max(200).optional(),
});

function sameSite(url: string): boolean {
  try {
    return new URL(url).origin === new URL(env.NEXT_PUBLIC_SITE_URL).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !sameSite(parsed.data.url)) {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (process.env.VERCEL_ENV === "preview" || !metaServerEnabled() || !(await metaConsentGiven())) {
    return new Response(null, { status: 204 });
  }
  if (
    !(await hitRateLimit(
      "meta-event",
      await clientIp(),
      60 * 60,
      META_OUTBOX.eventRateLimitPerHour,
    ))
  ) {
    return Response.json({ ok: false }, { status: 429 });
  }
  const input = parsed.data;
  const customData: Record<string, unknown> = {};
  if (input.contentIds?.length) {
    customData.content_ids = input.contentIds;
    customData.content_type = "product";
  }
  if (input.contentName) customData.content_name = input.contentName;
  await enqueueMetaEvent({
    name: input.name,
    eventId: input.eventId,
    time: new Date(),
    source: "website",
    url: input.url,
    visitor: await metaVisitor(input.fbclid),
    customData,
  });
  flushMetaOutboxLater();
  return new Response(null, { status: 204 });
}
