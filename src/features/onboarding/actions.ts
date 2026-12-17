"use server";

import { z } from "zod";
import { CHECKLIST_KIND_LABEL, CHECKLIST_MANAGE_ROLES } from "@/config/onboarding";
import { notify } from "@/features/notifications/server";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { formatDateWIB } from "@/lib/format";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  cancelChecklistSchema,
  checklistTaskSchema,
  exitInterviewSchema,
  startOffboardingSchema,
  templateIdSchema,
  templateSchema,
} from "./schemas";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const managerAction = roleActionClient(CHECKLIST_MANAGE_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501") return new ActionError(error.message);
  if (error.code === "22023" || error.code === "P0002" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function notifyRecipients(supabase: Client, checklistId: string) {
  const { data: list } = await supabase
    .from("hr_checklist_overview")
    .select("id, user_id, kind, last_day")
    .eq("id", checklistId)
    .maybeSingle();
  if (!list) return;
  const [{ data: recipients }, { data: person }] = await Promise.all([
    supabase.rpc("checklist_recipients", { p_checklist: checklistId }),
    supabase.from("profiles").select("full_name, email").eq("id", list.user_id).maybeSingle(),
  ]);
  const name = person?.full_name || person?.email || "karyawan";
  const label = CHECKLIST_KIND_LABEL[list.kind];
  for (const recipient of recipients ?? []) {
    const self = recipient.user_id === list.user_id;
    await notify([recipient.user_id], {
      kind: "checklist_tugas",
      title: self ? `${label} Anda dimulai` : `${label} ${name}`,
      body: list.last_day
        ? `${String(recipient.tasks)} tugas menunggu Anda. Hari kerja terakhir ${formatDateWIB(list.last_day)}.`
        : `${String(recipient.tasks)} tugas menunggu Anda.`,
      href: self ? "/portal/akun#checklist" : `/portal/onboarding?checklist=${checklistId}`,
      dedupeKey: `checklist:${checklistId}`,
      email: self,
    });
  }
}

export const saveTemplateAction = managerAction
  .inputSchema(templateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_checklist_template", {
      p_kind: parsedInput.kind,
      p_title: parsedInput.title,
      p_party: parsedInput.party,
      p_due_days: parsedInput.dueDays,
      p_id: parsedInput.id ?? undefined,
      p_description: parsedInput.description ?? undefined,
    });
    if (error) throw writeError(error, "Template gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const deleteTemplateAction = managerAction
  .inputSchema(templateIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_checklist_template", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Template gagal dihapus");
    return { ok: true as const };
  });

export const startOffboardingAction = managerAction
  .inputSchema(startOffboardingSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("start_offboarding", {
      p_user: parsedInput.userId,
      p_reason: parsedInput.reason,
      p_last_day: parsedInput.lastDay,
      p_note: parsedInput.note ?? undefined,
    });
    if (error) throw writeError(error, "Offboarding gagal dimulai");
    const id = z.uuid().parse(data);
    await notifyRecipients(ctx.supabase, id);
    return { id };
  });

export const setChecklistTaskAction = authActionClient
  .inputSchema(checklistTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("set_checklist_task", {
      p_task: parsedInput.taskId,
      p_done: parsedInput.done,
      p_note: parsedInput.note ?? undefined,
    });
    if (error) throw writeError(error, "Tugas gagal disimpan");
    return { status: data };
  });

export const saveExitInterviewAction = authActionClient
  .inputSchema(exitInterviewSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_exit_interview", {
      p_checklist: parsedInput.checklistId,
      p_reason: parsedInput.reason,
      p_rating: parsedInput.rating,
      p_would_return: parsedInput.wouldReturn,
      p_liked: parsedInput.liked ?? undefined,
      p_improve: parsedInput.improve ?? undefined,
      p_notes: parsedInput.notes ?? undefined,
    });
    if (error) throw writeError(error, "Exit interview gagal disimpan");
    return { status: data };
  });

export const cancelChecklistAction = managerAction
  .inputSchema(cancelChecklistSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_checklist", {
      p_checklist: parsedInput.checklistId,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Checklist gagal dibatalkan");
    return { ok: true as const };
  });
