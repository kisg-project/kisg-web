import { NextResponse, type NextRequest } from "next/server";
import { applicationCvUrl } from "@/features/recruitment/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub)
    return NextResponse.json({ ok: false, message: "Masuk dulu." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("lamaran") ?? "";
  if (!UUID.test(id))
    return NextResponse.json({ ok: false, message: "Lamaran tidak dikenal." }, { status: 400 });
  const url = await applicationCvUrl(id);
  if (!url)
    return NextResponse.json({ ok: false, message: "CV tidak ditemukan." }, { status: 404 });
  return NextResponse.redirect(url);
}
