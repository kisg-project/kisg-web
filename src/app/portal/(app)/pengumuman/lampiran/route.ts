import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ANNOUNCEMENT_FILE_MAX_BYTES, ANNOUNCER_ROLES } from "@/config/announcements";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BUCKET = "announcement-files";
const TYPES = { "application/pdf": "pdf", "image/webp": "webp", "image/jpeg": "jpg" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (!roles.some((role) => ANNOUNCER_ROLES.includes(role))) {
    return fail("Lampiran hanya bisa diunggah owner dan HR.", 403);
  }
  if (!(await hitRateLimit("lampiran-pengumuman", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih berkas dulu.");
  if (!isAllowed(file.type)) return fail("Lampiran harus foto atau PDF.");
  if (file.size > ANNOUNCEMENT_FILE_MAX_BYTES) return fail("Ukuran lampiran maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Berkas tidak valid.");
  const path = `${userId}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Lampiran gagal diunggah. Coba lagi.", 500);
  return NextResponse.json({ ok: true, path, mimeType: file.type, size: file.size });
}

export async function GET(request: NextRequest) {
  const fileId = request.nextUrl.searchParams.get("lampiran") ?? "";
  if (!UUID.test(fileId)) return fail("Lampiran tidak dikenal.");
  const supabase = await createSupabaseServerClient();
  const { data: file } = await supabase
    .from("announcement_files")
    .select("path, name")
    .eq("id", fileId)
    .maybeSingle();
  if (!file) return fail("Lampiran tidak ditemukan.", 404);
  const { data } = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .createSignedUrl(file.path, 60, { download: file.name });
  if (!data?.signedUrl) return fail("Lampiran tidak ditemukan.", 404);
  return NextResponse.redirect(data.signedUrl);
}
