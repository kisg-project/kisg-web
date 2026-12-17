import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ASSET_PHOTO_MAX_BYTES, ASSET_ROLES } from "@/config/assets";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TYPES = { "image/webp": "webp", "image/jpeg": "jpg" } as const;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

function isAllowed(type: string): type is keyof typeof TYPES {
  return type in TYPES;
}

function looksValid(bytes: Uint8Array, type: keyof typeof TYPES): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  const { roles } = await loadAccountRoles(supabase, userId);
  if (!roles.some((role) => (ASSET_ROLES as readonly string[]).includes(role))) {
    return fail("Anda tidak punya akses ke aset.", 403);
  }
  if (!(await hitRateLimit("foto-aset", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih foto dulu.");
  if (!isAllowed(file.type)) return fail("Foto harus berformat WebP atau JPEG.");
  if (file.size > ASSET_PHOTO_MAX_BYTES) return fail("Ukuran foto maksimal 1 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("Foto tidak valid.");
  const path = `${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from("asset-photos")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Foto gagal diunggah. Coba lagi.", 403);
  return NextResponse.json({ ok: true, path });
}
