"use server";

import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  SALES_COMMISSION_FINANCE_ROLES,
  salesCommissionIdSchema,
  salesPayPayoutSchema,
  salesPayoutIdSchema,
  salesSchemeActiveSchema,
  salesSchemeSchema,
} from "./schemas";

const ownerClient = roleActionClient(["owner"]);
const financeClient = roleActionClient(SALES_COMMISSION_FINANCE_ROLES);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

function schemeError(error: { code?: string; message: string }): Error {
  if (error.code === "23505") {
    return new ActionError(
      "Skema aktif untuk penerima, proyek, dan tipe ini sudah ada. Ubah skema itu saja.",
    );
  }
  return new Error(`Skema komisi tim gagal disimpan: ${error.message}`);
}

export const saveSalesSchemeAction = ownerClient
  .inputSchema(salesSchemeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const value = {
      basis: parsedInput.basis,
      rate: parsedInput.basis === "persen" ? (parsedInput.rate ?? null) : null,
      amount: parsedInput.basis === "nominal" ? (parsedInput.amount ?? null) : null,
      first_share: parsedInput.firstShare,
      first_trigger_percent: parsedInput.firstTriggerPercent,
      note: parsedInput.note,
    };
    if (parsedInput.id) {
      const { error } = await ctx.supabase
        .from("sales_commission_schemes")
        .update(value)
        .eq("id", parsedInput.id);
      if (error) throw schemeError(error);
      return { id: parsedInput.id };
    }
    const { data, error } = await ctx.supabase
      .from("sales_commission_schemes")
      .insert({
        ...value,
        role: parsedInput.role,
        project_id: parsedInput.projectId,
        unit_type_id: parsedInput.unitTypeId,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) throw schemeError(error);
    return { id: data.id };
  });

export const setSalesSchemeActiveAction = ownerClient
  .inputSchema(salesSchemeActiveSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_commission_schemes")
      .update({ is_active: parsedInput.active })
      .eq("id", parsedInput.schemeId);
    if (error) throw schemeError(error);
    return { active: parsedInput.active };
  });

export const recomputeSalesCommissionAction = financeClient
  .inputSchema(salesCommissionIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("recompute_sales_commission", {
      p_commission: parsedInput.commissionId,
    });
    if (error) throw rpcError(error, "Komisi gagal dihitung ulang");
    return { done: true };
  });

export const approveSalesPayoutAction = ownerClient
  .inputSchema(salesPayoutIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("approve_sales_commission_payout", {
      p_payout: parsedInput.payoutId,
    });
    if (error) throw rpcError(error, "Termin gagal disetujui");
    return { approved: true };
  });

export const paySalesPayoutAction = financeClient
  .inputSchema(salesPayPayoutSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("pay_sales_commission_payout", {
      p_payout: parsedInput.payoutId,
      p_paid_on: parsedInput.paidOn,
      p_transfer_ref: parsedInput.transferRef ?? "",
      p_proof_path: parsedInput.proofPath,
    });
    if (error) throw rpcError(error, "Pembayaran komisi gagal dicatat");
    return { paid: true };
  });
