import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { env } from "@/env";
import { cardVerificationSchema, type CardVerification } from "./schemas";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function verifyEmployeeCard(
  token: string,
): Promise<(CardVerification & { photoUrl: string | null }) | null> {
  if (!TOKEN.test(token)) return null;
  const { data, error } = await createSupabasePublicClient().rpc("verify_employee_card", {
    p_token: token,
  });
  if (error) throw new Error(`Verifikasi kartu gagal: ${error.message}`);
  const parsed = cardVerificationSchema.safeParse(data);
  if (!parsed.success) return null;
  return { ...parsed.data, photoUrl: parsed.data.active ? await cardPhoto(token) : null };
}

async function cardPhoto(token: string): Promise<string | null> {
  if (!env.SUPABASE_SECRET_KEY) return null;
  const admin = createSupabaseAdminClient();
  const { data: path } = await admin.rpc("employee_card_avatar", { p_token: token });
  if (!path) return null;
  const { data } = await admin.storage.from("avatars").createSignedUrl(path, 10 * 60);
  return data?.signedUrl ?? null;
}
