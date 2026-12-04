import "server-only";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import {
  SIGNATURE_ATTEMPTS,
  type ApprovalDecision,
  type ApprovalDocType,
} from "@/config/approvals";
import { ActionError } from "@/lib/safe-action";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { getSupabaseConfig } from "@/lib/supabase/config";
import type { Database } from "@/lib/supabase/database.types";
import { verifyFace } from "@/features/attendance/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { activeCredential, verifySignature } from "./webauthn";

async function faceEnrolled(userId: string): Promise<boolean> {
  const { data } = await createSupabaseAdminClient()
    .from("face_templates")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export async function confirmSignerPassword(signer: {
  userId: string;
  email: string;
  password: string;
}): Promise<void> {
  const allowed = await hitRateLimit("tanda-tangan", signer.userId, 15 * 60, SIGNATURE_ATTEMPTS);
  if (!allowed) throw new ActionError("Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
  const { url, publishableKey } = getSupabaseConfig();
  const verifier = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await verifier.auth.signInWithPassword({
    email: signer.email,
    password: signer.password,
  });
  if (error || data.user.id !== signer.userId) {
    throw new ActionError("Password salah. Persetujuan belum disimpan.");
  }
  await verifier.auth.signOut({ scope: "local" });
}

export async function signerUserAgent(): Promise<string | null> {
  const value = (await headers()).get("user-agent");
  return value ? value.slice(0, 500) : null;
}

export interface ConfirmedSignature {
  method: "biometrik" | "cadangan" | "wajah";
  credentialId: string | null;
}

export async function confirmSignature(
  signer: { userId: string; email: string },
  signature: {
    method: "biometrik" | "cadangan" | "wajah";
    password?: string;
    response?: AuthenticationResponseJSON;
    photoPath?: string;
  },
  doc: { docType: ApprovalDocType; docId: string; decision: ApprovalDecision },
): Promise<ConfirmedSignature> {
  const [credential, face] = await Promise.all([
    activeCredential(signer.userId),
    faceEnrolled(signer.userId),
  ]);
  if (!credential && !face) {
    throw new ActionError("Daftarkan sidik jari atau wajah dulu di Akun saya sebelum menyetujui.");
  }
  if (signature.method === "wajah") {
    if (!face) throw new ActionError("Daftarkan wajah dulu di Akun saya.");
    if (!signature.photoPath) throw new ActionError("Ambil foto wajah dulu untuk menandatangani.");
    const allowed = await hitRateLimit("tanda-tangan", signer.userId, 15 * 60, SIGNATURE_ATTEMPTS);
    if (!allowed) throw new ActionError("Terlalu banyak percobaan. Coba lagi dalam 15 menit.");
    const result = await verifyFace(signer.userId, signature.photoPath, "tanda_tangan");
    if (result.kind !== "cocok") {
      throw new ActionError("Wajah tidak cocok. Ulangi foto atau pakai sidik jari.");
    }
    return { method: "wajah", credentialId: null };
  }
  if (signature.method === "biometrik") {
    if (!credential) throw new ActionError("Daftarkan sidik jari dulu di Akun saya.");
    if (!signature.response) throw new ActionError("Sentuh sidik jari dulu untuk menandatangani.");
    const credentialId = await verifySignature(signer.userId, doc, signature.response);
    return { method: "biometrik", credentialId };
  }
  await confirmSignerPassword({ ...signer, password: signature.password ?? "" });
  return { method: "cadangan", credentialId: null };
}
