import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { CACHE_TAGS } from "@/config/cache-tags";
import { UNIT_MANAGER_ROLES } from "@/config/units";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_BYTES = 600 * 1024;
const TYPES = { "image/webp": "webp", "image/jpeg": "jpg" } as const;
const UUID = /^[0-9a-f-]{36}$/;
const BUCKET = "public-assets";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

function isAllowedType(type: string): type is keyof typeof TYPES {
  return type in TYPES;
}

function looksLikeImage(bytes: Uint8Array, type: keyof typeof TYPES): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

async function imageSize(bytes: Uint8Array): Promise<{ width: number; height: number } | null> {
  try {
    const meta = await sharp(bytes).metadata();
    return meta.width && meta.height ? { width: meta.width, height: meta.height } : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  const { roles } = await loadAccountRoles(supabase, userId);
  if (!roles.some((role) => (UNIT_MANAGER_ROLES as readonly string[]).includes(role))) {
    return fail("Hanya owner dan manajer marketing yang bisa mengatur siteplan.", 403);
  }
  if (!(await hitRateLimit("siteplan", userId, 60 * 60, 30))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const projectId = form?.get("proyek");
  const file = form?.get("gambar");
  if (typeof projectId !== "string" || !UUID.test(projectId)) return fail("Pilih proyek dulu.");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih gambar siteplan dulu.");
  if (!isAllowedType(file.type)) return fail("Format gambar harus WebP atau JPG.");
  if (file.size > MAX_BYTES) return fail("Ukuran gambar terlalu besar. Pilih gambar lain.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeImage(bytes, file.type)) return fail("File bukan gambar yang valid.");
  const size = await imageSize(bytes);
  if (!size) return fail("File bukan gambar yang valid.");
  if (size.width < 200 || size.height < 200)
    return fail("Ukuran gambar siteplan minimal 200 piksel.");

  const path = `siteplan/${projectId}/${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (upload.error) return fail("Gambar gagal diunggah. Coba lagi.", 500);
  const { data: old, error } = await supabase.rpc("set_project_siteplan", {
    p_project: projectId,
    p_path: path,
    p_width: size.width,
    p_height: size.height,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    if (error.code === "22023" || error.code === "42501") return fail(error.message);
    return fail("Siteplan gagal disimpan. Coba lagi.", 500);
  }
  if (old) await supabase.storage.from(BUCKET).remove([old]);
  revalidateTag(CACHE_TAGS.siteplan, { expire: 0 });
  return NextResponse.json({ ok: true });
}
