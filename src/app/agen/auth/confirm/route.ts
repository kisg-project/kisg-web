import type { NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { relativeRedirect } from "@/lib/http/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: readonly EmailOtpType[] = ["invite", "magiclink", "recovery", "email"];

function isAllowedType(value: string | null): value is EmailOtpType {
  return (ALLOWED_TYPES as readonly (string | null)[]).includes(value);
}

function safeAgentPath(next: string | null, fallback: string): string {
  return next && /^\/agen(\/[\w\-/]*)?$/.test(next) ? next : fallback;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const next = safeAgentPath(searchParams.get("next"), "/agen/reset-password");
  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (tokenHash && isAllowedType(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }
  return relativeRedirect(ok ? next : "/agen/login?error=tautan");
}
