import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { CUSTOMER_DOCUMENT_UPLOAD_ROLES } from "@/config/sales";
import { customerDocumentUrl, DOCUMENT_MAX_BYTES } from "@/features/sales/server";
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
  const { roles } = await loadAccountRoles(supabase, userId);
  if (!roles.some((role) => (CUSTOMER_DOCUMENT_UPLOAD_ROLES as readonly string[]).includes(role))) {
    return fail("Hanya tim penjualan yang bisa mengunggah berkas konsumen.", 403);
  }
  if (!(await hitRateLimit("berkas-konsumen", userId, 60 * 60, 120))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const leadId = form?.get("lead");
  const file = form?.get("file");
  if (typeof leadId !== "string" || !UUID.test(leadId)) return fail("Lead tidak dikenal.");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih berkas dulu.");
  if (!isAllowed(file.type)) return fail("Berkas harus foto atau PDF.");
  if (file.size > DOCUMENT_MAX_BYTES) return fail("Ukuran berkas maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Berkas tidak valid.");
  const { data: lead } = await supabase.from("leads").select("id").eq("id", leadId).maybeSingle();
  if (!lead) return fail("Lead tidak ditemukan.", 404);
  const path = `${leadId}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from("customer-documents")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Berkas gagal diunggah. Coba lagi.", 403);
  return NextResponse.json({ ok: true, path, mimeType: file.type, size: file.size });
}

export async function GET(request: NextRequest) {
  const documentId = request.nextUrl.searchParams.get("dokumen") ?? "";
  if (!UUID.test(documentId)) return fail("Berkas tidak dikenal.");
  const url = await customerDocumentUrl(documentId);
  if (!url) return fail("Berkas tidak ditemukan.", 404);
  return NextResponse.redirect(url);
}
