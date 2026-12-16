import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { EMPLOYEE_DOCUMENT_MAX_BYTES, HR_ROLES } from "@/config/hr";
import { employeeDocumentUrl } from "@/features/hr/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
  if (!(await hitRateLimit("dokumen-karyawan", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const owner = form?.get("karyawan");
  const file = form?.get("file");
  if (typeof owner !== "string" || !UUID.test(owner)) return fail("Karyawan tidak dikenal.");
  if (owner !== userId) {
    const { roles } = await loadAccountRoles(supabase, userId);
    if (!roles.some((role) => (HR_ROLES as readonly string[]).includes(role))) {
      return fail("Anda hanya bisa mengunggah dokumen sendiri.", 403);
    }
  }
  if (!(file instanceof File) || file.size === 0) return fail("Pilih berkas dulu.");
  if (!isAllowed(file.type)) return fail("Berkas harus foto atau PDF.");
  if (file.size > EMPLOYEE_DOCUMENT_MAX_BYTES) return fail("Ukuran berkas maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Berkas tidak valid.");
  const path = `${owner}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from("employee-documents")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Berkas gagal diunggah. Coba lagi.", 403);
  return NextResponse.json({ ok: true, path, mimeType: file.type, size: file.size });
}

export async function GET(request: NextRequest) {
  const documentId = request.nextUrl.searchParams.get("dokumen") ?? "";
  if (!UUID.test(documentId)) return fail("Dokumen tidak dikenal.");
  const url = await employeeDocumentUrl(documentId);
  if (!url) return fail("Dokumen tidak ditemukan.", 404);
  return NextResponse.redirect(url);
}
