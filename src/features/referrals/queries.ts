import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RewardStatus } from "./schemas";

export interface ReferralSettings {
  enabled: boolean;
  rewardAmount: number;
  terms: string | null;
}

export async function getReferralSettings(): Promise<ReferralSettings> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("referral_settings")
    .select("enabled, reward_amount, terms")
    .eq("id", true)
    .maybeSingle();
  return {
    enabled: data?.enabled ?? false,
    rewardAmount: data?.reward_amount ?? 0,
    terms: data?.terms ?? null,
  };
}

export interface ReferralReward {
  id: string;
  leadId: string;
  leadName: string | null;
  leadStage: string | null;
  amount: number;
  status: RewardStatus;
  paidOn: string | null;
  transferRef: string | null;
  hasProof: boolean;
}

export interface ReferralCode {
  id: string;
  code: string;
  holderName: string;
  holderPhone: string;
  isActive: boolean;
  createdAt: string;
  rewards: ReferralReward[];
}

export async function listReferralCodes(): Promise<ReferralCode[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("referral_codes")
    .select(
      "id, code, holder_name, holder_phone, is_active, created_at, rewards:referral_rewards(id, lead_id, amount, status, paid_on, transfer_ref, proof_path)",
    )
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(`Gagal memuat kode referral: ${error.message}`);
  const ids = data.flatMap((row) => row.rewards.map((reward) => reward.lead_id));
  const { data: leads } = ids.length
    ? await supabase.rpc("referral_lead_names", { p_leads: ids })
    : { data: [] };
  const byId = new Map((leads ?? []).map((lead) => [lead.id, lead]));
  return data.map((row) => ({
    id: row.id,
    code: row.code,
    holderName: row.holder_name,
    holderPhone: row.holder_phone,
    isActive: row.is_active,
    createdAt: row.created_at,
    rewards: row.rewards.map((reward) => {
      const lead = byId.get(reward.lead_id);
      return {
        id: reward.id,
        leadId: reward.lead_id,
        leadName: lead?.full_name ?? null,
        leadStage: lead?.stage ?? null,
        amount: reward.amount,
        status: reward.status,
        paidOn: reward.paid_on,
        transferRef: reward.transfer_ref,
        hasProof: Boolean(reward.proof_path),
      };
    }),
  }));
}

export async function referralForLead(leadId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("referral_rewards")
    .select("status, amount, code:referral_codes(code, holder_name)")
    .eq("lead_id", leadId)
    .maybeSingle();
  if (!data) return null;
  return {
    status: data.status,
    amount: data.amount,
    code: data.code.code,
    holderName: data.code.holder_name,
  };
}

export async function rewardProofUrl(rewardId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("referral_rewards")
    .select("proof_path")
    .eq("id", rewardId)
    .maybeSingle();
  if (!data?.proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("referral-proofs")
    .createSignedUrl(data.proof_path, 60);
  return signed?.signedUrl ?? null;
}
