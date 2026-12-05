import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { rewardProofUrl } from "@/features/referrals/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TYPES = { "application/pdf": "pdf", "image/webp": "webp", "image/jpeg": "jpg" } as const;
const UUID = /^[0-9a-f-]{36}$/;
const MAX_BYTES = 5 * 1024 * 1024;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

function isAllowed(type: string): type is keyof typeof TYPES {
  return type in TYPES;
}

function looksValid(bytes: Uint8Array, type: keyof typeof TYPES): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (type === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  const { roles } = await loadAccountRoles(supabase, userId);
  if (!roles.some((role) => role === "owner" || role === "finance")) {
    return fail("Hanya owner atau keuangan yang bisa mengunggah bukti.", 403);
  }
  if (!(await hitRateLimit("bukti-referral", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const rewardId = form?.get("hadiah");
  const file = form?.get("file");
  if (typeof rewardId !== "string" || !UUID.test(rewardId)) return fail("Hadiah tidak dikenal.");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih bukti transfer.");
  if (!isAllowed(file.type)) return fail("Bukti harus foto atau PDF.");
  if (file.size > MAX_BYTES) return fail("Ukuran bukti maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("File bukti tidak valid.");
  const path = `${rewardId}/bukti-${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from("referral-proofs")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Bukti gagal diunggah. Coba lagi.", 403);
  return NextResponse.json({ ok: true, path });
}

export async function GET(request: NextRequest) {
  const rewardId = request.nextUrl.searchParams.get("hadiah") ?? "";
  if (!UUID.test(rewardId)) return fail("Hadiah tidak dikenal.");
  const url = await rewardProofUrl(rewardId);
  if (!url) return fail("Bukti belum tersedia.", 404);
  return NextResponse.redirect(url);
}
