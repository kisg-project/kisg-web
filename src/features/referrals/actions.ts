"use server";

import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  attachCodeSchema,
  codeActiveSchema,
  createCodeSchema,
  payRewardSchema,
  referralSettingsSchema,
  rewardIdSchema,
} from "./schemas";

const ownerClient = roleActionClient(["owner"]);
const salesClient = roleActionClient(["owner", "marketing_manager", "marketing"]);
const managerClient = roleActionClient(["owner", "marketing_manager"]);
const financeClient = roleActionClient(["owner", "finance"]);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

export const saveReferralSettingsAction = ownerClient
  .inputSchema(referralSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("referral_settings")
      .update({
        enabled: parsedInput.enabled,
        reward_amount: parsedInput.rewardAmount,
        terms: parsedInput.terms,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Pengaturan referral gagal disimpan: ${error.message}`);
    return { enabled: parsedInput.enabled };
  });

export const createReferralCodeAction = salesClient
  .inputSchema(createCodeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("create_referral_code", {
      p_holder_name: parsedInput.holderName,
      p_holder_phone: parsedInput.holderPhone,
    });
    if (error) throw rpcError(error, "Kode referral gagal dibuat");
    return { code: data };
  });

export const setCodeActiveAction = managerClient
  .inputSchema(codeActiveSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("referral_codes")
      .update({ is_active: parsedInput.active })
      .eq("id", parsedInput.codeId);
    if (error) {
      if (error.code === "23505") {
        throw new ActionError("Nomor ini sudah punya kode aktif lain.");
      }
      throw new Error(`Kode referral gagal diubah: ${error.message}`);
    }
    return { active: parsedInput.active };
  });

export const attachReferralCodeAction = managerClient
  .inputSchema(attachCodeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("attach_referral_code", {
      p_lead: parsedInput.leadId,
      p_code: parsedInput.code,
    });
    if (error) throw rpcError(error, "Kode referral gagal ditautkan");
    return { attached: true };
  });

export const approveRewardAction = ownerClient
  .inputSchema(rewardIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("approve_referral_reward", {
      p_reward: parsedInput.rewardId,
    });
    if (error) throw rpcError(error, "Hadiah gagal disetujui");
    return { approved: true };
  });

export const payRewardAction = financeClient
  .inputSchema(payRewardSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("pay_referral_reward", {
      p_reward: parsedInput.rewardId,
      p_paid_on: parsedInput.paidOn,
      p_transfer_ref: parsedInput.transferRef ?? "",
      p_proof_path: parsedInput.proofPath,
    });
    if (error) throw rpcError(error, "Pembayaran hadiah gagal dicatat");
    return { paid: true };
  });
