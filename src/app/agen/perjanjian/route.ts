import { NextResponse } from "next/server";
import { requireAgentUser } from "@/features/agents/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const user = await requireAgentUser();
  const supabase = await createSupabaseServerClient();
  const { data: agent } = await supabase
    .from("agents")
    .select("agreement_path")
    .eq("id", user.agent.id)
    .maybeSingle();
  if (!agent?.agreement_path) {
    return NextResponse.json({ ok: false, message: "Perjanjian belum tersedia." }, { status: 404 });
  }
  const { data } = await supabase.storage
    .from("agent-documents")
    .createSignedUrl(agent.agreement_path, 60);
  if (!data) {
    return NextResponse.json({ ok: false, message: "Perjanjian gagal dibuka." }, { status: 500 });
  }
  return NextResponse.redirect(data.signedUrl);
}
