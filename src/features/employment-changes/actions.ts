"use server";

import { z } from "zod";
import { CONTRACT_MANAGE_ROLES } from "@/config/contracts";
import { CHANGE_KIND_LABEL } from "@/config/employment-changes";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { cancelChangeSchema, changeIdSchema, changeSchema } from "./schemas";

const managerAction = roleActionClient(CONTRACT_MANAGE_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data mutasi tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

export const saveChangeAction = managerAction
  .inputSchema(changeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const changePosition =
      parsedInput.changePosition || parsedInput.kind === "promosi" || parsedInput.kind === "demosi";
    const changeSalary = parsedInput.changeSalary || parsedInput.kind === "penyesuaian_gaji";
    const { data, error } = await ctx.supabase.rpc("save_employment_change", {
      p_user: parsedInput.userId,
      p_kind: parsedInput.kind,
      p_effective_on: parsedInput.effectiveOn,
      p_reason: parsedInput.reason,
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
      p_change_position: changePosition && parsedInput.kind !== "penyesuaian_gaji",
      ...(changePosition && parsedInput.toPositionId
        ? { p_to_position: parsedInput.toPositionId }
        : {}),
      p_change_location: parsedInput.changeLocation,
      ...(parsedInput.changeLocation && parsedInput.toLocationId
        ? { p_to_location: parsedInput.toLocationId }
        : {}),
      p_change_manager: parsedInput.changeManager,
      ...(parsedInput.changeManager && parsedInput.toManagerId
        ? { p_to_manager: parsedInput.toManagerId }
        : {}),
      p_change_salary: changeSalary,
      ...(changeSalary && parsedInput.toBaseSalary !== null
        ? { p_to_base_salary: parsedInput.toBaseSalary }
        : {}),
      ...(changeSalary && parsedInput.toAllowance !== null
        ? { p_to_allowance: parsedInput.toAllowance }
        : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Mutasi gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const submitChangeAction = managerAction
  .inputSchema(changeIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_employment_change", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Mutasi gagal diajukan");
    const [assignees, { data: header }] = await Promise.all([
      openApprovalAssignees("mutasi_karyawan", parsedInput.id),
      createSupabaseAdminClient()
        .from("employment_changes")
        .select("number, kind")
        .eq("id", parsedInput.id)
        .maybeSingle(),
    ]);
    await notify(
      assignees.filter((id) => id !== ctx.userId),
      {
        kind: "persetujuan_baru",
        title: `${header ? CHANGE_KIND_LABEL[header.kind] : "Mutasi"} ${header?.number ?? ""} menunggu persetujuan Anda`,
        body: "Periksa jabatan, lokasi, atasan, dan gaji baru.",
        href: "/portal/persetujuan",
        dedupeKey: `mutasi:${parsedInput.id}:diajukan:${new Date().toISOString().slice(0, 16)}`,
        email: true,
      },
    );
    return { ok: true as const };
  });

export const cancelChangeAction = managerAction
  .inputSchema(cancelChangeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_employment_change", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Mutasi gagal dibatalkan");
    return { ok: true as const };
  });
