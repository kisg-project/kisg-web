import { timingSafeEqual } from "node:crypto";
import { notifyLeadEntry } from "@/features/crm/server";
import { flushMetaOutbox, processMetaLeads, syncMetaSpend } from "@/lib/meta";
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
  const [leads, outbox, spend] = await Promise.allSettled([
    processMetaLeads(notifyLeadEntry),
    flushMetaOutbox(),
    syncMetaSpend(),
  ]);
  if (leads.status === "rejected") console.error("Lead iklan Meta gagal diproses", leads.reason);
  if (outbox.status === "rejected") console.error("Worker antrean Meta gagal", outbox.reason);
  if (spend.status === "rejected")
    console.error("Biaya iklan Meta gagal disinkronkan", spend.reason);
  if ([leads, outbox, spend].every((task) => task.status === "rejected")) {
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({
    ok: true,
    ...(outbox.status === "fulfilled" ? outbox.value : { sent: 0, failed: 0 }),
    leads: leads.status === "fulfilled" ? leads.value : null,
    spend: spend.status === "fulfilled" ? spend.value : null,
  });
}
