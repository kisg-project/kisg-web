import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AB_COOKIE, isAbSeed } from "@/lib/ab-test";
import { clientIp, hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({ pageId: z.uuid() });
const BOT_AGENT = /bot|crawl|spider|slurp|facebookexternalhit|lighthouse|bingpreview|pagespeed/i;

function hostOf(value: string): string | null {
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

function done(status = 204) {
  return new NextResponse(null, { status });
}

export async function POST(request: NextRequest) {
  if (process.env.VERCEL_ENV === "preview") return done();
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (origin && hostOf(origin) !== host) return done(403);
  const seed = request.cookies.get(AB_COOKIE)?.value;
  const agent = request.headers.get("user-agent") ?? "";
  if (!isAbSeed(seed) || !agent || BOT_AGENT.test(agent)) return done();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return done(400);
  if (!(await hitRateLimit("lp-visit", await clientIp(), 60 * 60, 1200))) return done();
  const { error } = await createSupabaseAdminClient().rpc("record_landing_visit", {
    p_page: parsed.data.pageId,
    p_visitor: seed,
  });
  if (error) {
    console.error("Kunjungan landing page gagal dicatat", error.message);
    return done(500);
  }
  return done();
}
