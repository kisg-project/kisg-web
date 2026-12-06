"use server";

import { ActionError, roleActionClient } from "@/lib/safe-action";
import { SPEND_EDIT_ROLES, spendIdSchema, spendSchema } from "./schemas";

const spendClient = roleActionClient(SPEND_EDIT_ROLES);

function spendError(error: { code?: string; message: string }): Error {
  if (error.code === "23505") {
    return new ActionError(
      "Biaya untuk bulan, proyek, dan sumber ini sudah ada. Ubah biaya itu saja.",
    );
  }
  if (error.code === "42501" || error.code === "22023") return new ActionError(error.message);
  return new Error(`Biaya pemasaran gagal disimpan: ${error.message}`);
}

export const saveSpendAction = spendClient
  .inputSchema(spendSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.id) {
      const { data, error } = await ctx.supabase
        .from("marketing_spends")
        .update({ amount: parsedInput.amount, note: parsedInput.note })
        .eq("id", parsedInput.id)
        .select("id");
      if (error) throw spendError(error);
      if (data.length === 0) {
        throw new ActionError(
          "Biaya ini sudah dihapus atau tercatat otomatis. Muat ulang halaman.",
        );
      }
      return { id: parsedInput.id };
    }
    const { data, error } = await ctx.supabase
      .from("marketing_spends")
      .insert({
        month: `${parsedInput.month}-01`,
        project_id: parsedInput.projectId,
        source: parsedInput.source,
        amount: parsedInput.amount,
        note: parsedInput.note,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) throw spendError(error);
    return { id: data.id };
  });

export const deleteSpendAction = spendClient
  .inputSchema(spendIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_marketing_spend", {
      p_spend: parsedInput.spendId,
    });
    if (error) throw spendError(error);
    return { deleted: true };
  });
