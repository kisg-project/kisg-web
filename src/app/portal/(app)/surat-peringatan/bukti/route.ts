import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { HR_ROLES } from "@/config/hr";
import { WARNING_EVIDENCE_MAX_BYTES } from "@/config/warnings";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BUCKET = "warning-evidence";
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
  if (!(await hitRateLimit("bukti-sp", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const employee = form?.get("karyawan");
  const file = form?.get("file");
  if (typeof employee !== "string" || !UUID.test(employee) || employee === userId) {
    return fail("Karyawan tidak dikenal.");
  }
  const admin = createSupabaseAdminClient();
  const { roles } = await loadAccountRoles(supabase, userId);
  if (!roles.some((role) => (HR_ROLES as readonly string[]).includes(role))) {
    const { data: profile } = await admin
      .from("employee_profiles")
      .select("manager_id")
      .eq("user_id", employee)
      .maybeSingle();
    if (profile?.manager_id !== userId) {
      return fail("Bukti hanya bisa diunggah HR atau atasan langsung.", 403);
    }
  }
  if (!(file instanceof File) || file.size === 0) return fail("Pilih berkas dulu.");
  if (!isAllowed(file.type)) return fail("Bukti harus foto atau PDF.");
  if (file.size > WARNING_EVIDENCE_MAX_BYTES) return fail("Ukuran bukti maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Berkas tidak valid.");
  const path = `${employee}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await admin.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Bukti gagal diunggah. Coba lagi.", 500);
  return NextResponse.json({ ok: true, path, mimeType: file.type, size: file.size });
}

export async function GET(request: NextRequest) {
  const evidenceId = request.nextUrl.searchParams.get("bukti") ?? "";
  if (!UUID.test(evidenceId)) return fail("Bukti tidak dikenal.");
  const supabase = await createSupabaseServerClient();
  const { data: path } = await supabase.rpc("warning_evidence_path", { p_id: evidenceId });
  if (!path) return fail("Bukti tidak ditemukan.", 404);
  const { data } = await createSupabaseAdminClient().storage.from(BUCKET).createSignedUrl(path, 60);
  if (!data?.signedUrl) return fail("Bukti tidak ditemukan.", 404);
  return NextResponse.redirect(data.signedUrl);
}
