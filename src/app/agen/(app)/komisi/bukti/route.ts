import { NextResponse, type NextRequest } from "next/server";
import { payoutProof, requireAgentUser } from "@/features/agents/server";

export async function GET(request: NextRequest) {
  await requireAgentUser();
  const payoutId = request.nextUrl.searchParams.get("termin") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(payoutId)) {
    return NextResponse.json({ ok: false, message: "Termin tidak dikenal." }, { status: 400 });
  }
  const url = await payoutProof(payoutId);
  if (!url) {
    return NextResponse.json({ ok: false, message: "Bukti belum tersedia." }, { status: 404 });
  }
  return NextResponse.redirect(url);
}
