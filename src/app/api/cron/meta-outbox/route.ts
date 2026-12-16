import { timingSafeEqual } from "node:crypto";
import { flushMetaOutbox } from "@/lib/meta";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 30;

async function authorized(request: Request): Promise<boolean> {
  const given = request.headers.get("x-worker-secret") ?? "";
  if (!given) return false;
  const { data, error } = await createSupabaseAdminClient().rpc("meta_worker_secret");
  if (error || !data) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(data);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!(await authorized(request))) return Response.json({ ok: false }, { status: 401 });
  try {
    return Response.json({ ok: true, ...(await flushMetaOutbox()) });
  } catch (error) {
    console.error("Worker antrean Meta gagal", error);
    return Response.json({ ok: false }, { status: 500 });
  }
}
