"use server";

import { hasPortalRole } from "@/config/roles";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { awaySchema, flowSchema, removeAwaySchema } from "../schemas/chain";

const todayWib = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export const saveFlowAction = roleActionClient(["owner"])
  .inputSchema(flowSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_approval_flow", {
      p_doc_type: parsedInput.docType,
      p_escalate_hours: parsedInput.escalateHours,
      p_reminder_hours: parsedInput.reminderHours,
      p_steps: parsedInput.steps.map((step) => ({
        kind: step.kind,
        position_id: step.kind === "jabatan" ? step.positionId : null,
        label: step.label,
        min_amount: step.minAmount,
      })),
    });
    if (error?.code === "22023" || error?.code === "42501") throw new ActionError(error.message);
    if (error) throw new Error(`Alur persetujuan gagal disimpan: ${error.message}`);
    return { ok: true as const };
  });

export const addAwayAction = authActionClient
  .inputSchema(awaySchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.endsOn < todayWib()) throw new ActionError("Tanggal selesai sudah lewat.");
    const delegateId = parsedInput.delegateId === "tanpa" ? null : parsedInput.delegateId;
    if (delegateId === ctx.userId) throw new ActionError("Pilih orang lain sebagai pengganti.");
    if (delegateId) {
      const admin = createSupabaseAdminClient();
      const [{ data: person }, { data: roles }] = await Promise.all([
        admin.from("profiles").select("is_active, deleted_at").eq("id", delegateId).maybeSingle(),
        admin.from("user_roles").select("role").eq("user_id", delegateId),
      ]);
      if (
        !person?.is_active ||
        person.deleted_at ||
        !hasPortalRole((roles ?? []).map((row) => row.role))
      ) {
        throw new ActionError("Pengganti ini tidak aktif. Pilih karyawan lain.");
      }
    }
    const { data: overlap } = await ctx.supabase
      .from("approval_delegations")
      .select("id")
      .eq("user_id", ctx.userId)
      .lte("starts_on", parsedInput.endsOn)
      .gte("ends_on", parsedInput.startsOn)
      .limit(1);
    if ((overlap ?? []).length > 0) {
      throw new ActionError("Sudah ada jadwal tidak di kantor di tanggal itu.");
    }
    const { error } = await ctx.supabase.from("approval_delegations").insert({
      user_id: ctx.userId,
      delegate_id: delegateId,
      starts_on: parsedInput.startsOn,
      ends_on: parsedInput.endsOn,
    });
    if (error) throw new Error(`Jadwal tidak di kantor gagal disimpan: ${error.message}`);
    return { ok: true as const };
  });

export const removeAwayAction = authActionClient
  .inputSchema(removeAwaySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("approval_delegations")
      .delete()
      .eq("id", parsedInput.id)
      .eq("user_id", ctx.userId);
    if (error) throw new Error(`Jadwal tidak di kantor gagal dihapus: ${error.message}`);
    return { ok: true as const };
  });
