import "server-only";
import { cookies } from "next/headers";
import { env } from "@/env";
import type { FaceEmbedding } from "@/lib/face/engine";
import { cosine, MATCH_THRESHOLD } from "@/lib/face/math";
import { stubEmbedding } from "@/lib/face/stub";
import { openTemplate, sealTemplate } from "@/lib/face/template";

const FACE_MODEL = "sface-2021dec-int8";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const FACE_STUB_COOKIE = "e2e-wajah";
const BUCKET = "attendance-photos";

let keyCache: string | null = null;

async function faceKey(): Promise<string> {
  if (keyCache) return keyCache;
  const { data, error } = await createSupabaseAdminClient().rpc("face_template_key");
  if (error || !data)
    throw new Error(`Kunci sidik wajah tidak tersedia: ${error?.message ?? "kosong"}`);
  keyCache = data;
  return data;
}

async function embeddingFor(userId: string, photoPath: string): Promise<FaceEmbedding> {
  if (env.FACE_MATCH_MOCK === "1") {
    const seed = (await cookies()).get(FACE_STUB_COOKIE)?.value || userId;
    return { kind: "ok", embedding: stubEmbedding(seed) };
  }
  const { data, error } = await createSupabaseAdminClient()
    .storage.from(BUCKET)
    .download(photoPath);
  if (error) throw new Error(`Foto wajah gagal dibaca: ${error.message}`);
  const { faceEmbedding } = await import("@/lib/face/engine");
  return faceEmbedding(new Uint8Array(await data.arrayBuffer()));
}

function ownPhoto(userId: string, photoPath: string): boolean {
  return photoPath.startsWith(`${userId}/`) && !photoPath.includes("..");
}

async function recordCheck(row: {
  userId: string;
  photoPath: string;
  purpose: "daftar" | "absen" | "tanda_tangan";
  score: number | null;
  matched: boolean;
  reason?: string;
}) {
  const { error } = await createSupabaseAdminClient()
    .from("face_checks")
    .insert({
      user_id: row.userId,
      photo_path: row.photoPath,
      purpose: row.purpose,
      score: row.score,
      matched: row.matched,
      reason: row.reason ?? null,
    });
  if (error) throw new Error(`Hasil cek wajah gagal dicatat: ${error.message}`);
}

export type EnrollResult =
  | { kind: "ok" }
  | { kind: "tidak_ada_wajah" }
  | { kind: "banyak_wajah" }
  | { kind: "wajah_terdaftar" };

export async function enrollFace(userId: string, photoPath: string): Promise<EnrollResult> {
  if (!ownPhoto(userId, photoPath)) throw new Error("Foto bukan milik akun ini.");
  const result = await embeddingFor(userId, photoPath);
  if (result.kind !== "ok") {
    await recordCheck({
      userId,
      photoPath,
      purpose: "daftar",
      score: null,
      matched: false,
      reason: result.kind,
    });
    return result;
  }
  const admin = createSupabaseAdminClient();
  const key = await faceKey();
  const { data: others, error } = await admin
    .from("face_templates")
    .select("user_id, template")
    .neq("user_id", userId);
  if (error) throw new Error(`Sidik wajah lain gagal dibaca: ${error.message}`);
  const closest = Math.max(
    -1,
    ...others.map((row) => cosine(openTemplate(row.template, key), result.embedding)),
  );
  if (closest >= MATCH_THRESHOLD) {
    await recordCheck({
      userId,
      photoPath,
      purpose: "daftar",
      score: closest,
      matched: false,
      reason: "wajah_terdaftar",
    });
    return { kind: "wajah_terdaftar" };
  }
  const { error: saveError } = await admin.from("face_templates").upsert(
    {
      user_id: userId,
      template: sealTemplate(result.embedding, key),
      model: FACE_MODEL,
      photo_path: photoPath,
      consent_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (saveError) throw new Error(`Sidik wajah gagal disimpan: ${saveError.message}`);
  await recordCheck({ userId, photoPath, purpose: "daftar", score: null, matched: true });
  return { kind: "ok" };
}

export type VerifyResult =
  | { kind: "cocok"; score: number }
  | { kind: "tidak_cocok"; score: number }
  | { kind: "tidak_ada_wajah" }
  | { kind: "banyak_wajah" }
  | { kind: "perlu_daftar" };

export async function verifyFace(
  userId: string,
  photoPath: string,
  purpose: "absen" | "tanda_tangan" = "absen",
): Promise<VerifyResult> {
  if (!ownPhoto(userId, photoPath)) throw new Error("Foto bukan milik akun ini.");
  const { data: template, error } = await createSupabaseAdminClient()
    .from("face_templates")
    .select("template")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Sidik wajah gagal dibaca: ${error.message}`);
  if (!template) return { kind: "perlu_daftar" };
  const result = await embeddingFor(userId, photoPath);
  if (result.kind !== "ok") {
    await recordCheck({
      userId,
      photoPath,
      purpose,
      score: null,
      matched: false,
      reason: result.kind,
    });
    return result;
  }
  const score = cosine(openTemplate(template.template, await faceKey()), result.embedding);
  const matched = score >= MATCH_THRESHOLD;
  await recordCheck({ userId, photoPath, purpose, score, matched });
  return matched ? { kind: "cocok", score } : { kind: "tidak_cocok", score };
}

export async function forgetFace(userId: string): Promise<void> {
  const { error } = await createSupabaseAdminClient()
    .from("face_templates")
    .delete()
    .eq("user_id", userId);
  if (error) throw new Error(`Sidik wajah gagal dihapus: ${error.message}`);
}
