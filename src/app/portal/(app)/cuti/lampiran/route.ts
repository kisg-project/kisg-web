import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { HR_ROLES } from "@/config/hr";
import { LEAVE_ATTACHMENT_MAX_BYTES } from "@/config/leave";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BUCKET = "leave-attachments";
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
  if (!(await hitRateLimit("lampiran-cuti", userId, 60 * 60, 40))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const chosen = form?.get("karyawan");
  const file = form?.get("file");
  const employee = typeof chosen === "string" && chosen ? chosen : userId;
  if (!UUID.test(employee)) return fail("Karyawan tidak dikenal.");
  if (employee !== userId) {
    const { roles } = await loadAccountRoles(supabase, userId);
    if (!roles.some((role) => (HR_ROLES as readonly string[]).includes(role))) {
      return fail("Lampiran untuk karyawan lain diunggah HR.", 403);
    }
  }
  if (!(file instanceof File) || file.size === 0) return fail("Pilih berkas dulu.");
  if (!isAllowed(file.type)) return fail("Lampiran harus foto atau PDF.");
  if (file.size > LEAVE_ATTACHMENT_MAX_BYTES) return fail("Ukuran lampiran maksimal 2 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Berkas tidak valid.");
  const path = `${employee}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Lampiran gagal diunggah. Coba lagi.", 500);
  return NextResponse.json({ ok: true, path, mimeType: file.type, size: file.size });
}

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("cuti") ?? "";
  if (!UUID.test(id)) return fail("Lampiran tidak dikenal.");
  const supabase = await createSupabaseServerClient();
  const { data: row } = await supabase
    .from("leave_requests")
    .select("attachment_path")
    .eq("id", id)
    .maybeSingle();
  if (!row?.attachment_path) return fail("Lampiran tidak ditemukan.", 404);
  const { data } = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .createSignedUrl(row.attachment_path, 60);
  if (!data?.signedUrl) return fail("Lampiran tidak ditemukan.", 404);
  return NextResponse.redirect(data.signedUrl);
}
