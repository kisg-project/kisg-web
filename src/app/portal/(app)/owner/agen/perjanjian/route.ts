import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AGREEMENT_MAX_BYTES } from "@/features/agents/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BUCKET = "agent-documents";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

async function session() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  const { roles } = await loadAccountRoles(supabase, userId);
  return { supabase, userId, roles };
}

export async function POST(request: NextRequest) {
  const current = await session();
  if (!current) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  if (!current.roles.includes("owner")) return fail("Hanya owner yang bisa mengunggah.", 403);
  if (!(await hitRateLimit("perjanjian-agen", current.userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const agentId = form?.get("agen");
  const file = form?.get("file");
  if (typeof agentId !== "string" || !/^[0-9a-f-]{36}$/.test(agentId)) {
    return fail("Agen tidak dikenal.");
  }
  if (!(file instanceof File) || file.size === 0) return fail("Pilih file PDF.");
  if (file.type !== "application/pdf") return fail("Pilih file PDF.");
  if (file.size > AGREEMENT_MAX_BYTES) return fail("Ukuran PDF maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-")
    return fail("File bukan PDF yang valid.");

  const { supabase } = current;
  const { data: agent } = await supabase
    .from("agents")
    .select("agreement_path")
    .eq("id", agentId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!agent) return fail("Agen tidak ditemukan.", 404);
  const path = `${agentId}/perjanjian-${randomUUID()}.pdf`;
  const upload = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (upload.error) return fail("Perjanjian gagal diunggah. Coba lagi.", 403);
  const { error } = await supabase
    .from("agents")
    .update({ agreement_path: path })
    .eq("id", agentId);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return fail("Perjanjian gagal disimpan. Coba lagi.", 500);
  }
  if (agent.agreement_path) await supabase.storage.from(BUCKET).remove([agent.agreement_path]);
  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const current = await session();
  if (!current) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  if (!current.roles.some((role) => role === "owner" || role === "finance")) {
    return fail("Anda tidak punya akses ke dokumen ini.", 403);
  }
  const agentId = request.nextUrl.searchParams.get("agen") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(agentId)) return fail("Agen tidak dikenal.");
  const { data: agent } = await current.supabase
    .from("agents")
    .select("agreement_path")
    .eq("id", agentId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!agent?.agreement_path) return fail("Perjanjian belum diunggah.", 404);
  const { data } = await current.supabase.storage
    .from(BUCKET)
    .createSignedUrl(agent.agreement_path, 60);
  if (!data) return fail("Perjanjian gagal dibuka. Coba lagi.", 500);
  return NextResponse.redirect(data.signedUrl);
}
