"use server";

import { z } from "zod";
import { LETTER_MANAGE_ROLES, LETTER_ROLES, LETTER_TEMPLATE_ROLES } from "@/config/letters";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { draftLetterBody } from "./queries";
import {
  letterIdSchema,
  letterRejectSchema,
  letterRequestSchema,
  letterSubmitSchema,
  letterTypeSchema,
} from "./schemas";

const employeeAction = roleActionClient(LETTER_ROLES);
const managerAction = roleActionClient(LETTER_MANAGE_ROLES);
const templateAction = roleActionClient(LETTER_TEMPLATE_ROLES);

const HREF = (id: string) => `/portal/surat?surat=${id}`;

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data surat tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function letterHeader(id: string) {
  const { data } = await createSupabaseAdminClient()
    .from("hr_letters")
    .select("number, type_name, user_id, requested_by, status")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export const requestLetterAction = employeeAction
  .inputSchema(letterRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_hr_letter", {
      p_type: parsedInput.typeId,
      p_purpose: parsedInput.purpose,
      ...(parsedInput.userId ? { p_user: parsedInput.userId } : {}),
      ...(parsedInput.needsAssignment
        ? {
            p_destination: parsedInput.destination,
            p_task_starts_on: parsedInput.taskStartsOn,
            p_task_ends_on: parsedInput.taskEndsOn,
          }
        : {}),
    });
    if (error) throw writeError(error, "Permintaan surat gagal dikirim");
    const id = z.uuid().parse(data);
    if (!ctx.roles.some((role) => LETTER_MANAGE_ROLES.includes(role))) {
      const [header, staff] = await Promise.all([
        letterHeader(id),
        createSupabaseAdminClient()
          .from("user_roles")
          .select("user_id")
          .in("role", ["hr_manager", "hr_staff"]),
      ]);
      await notify(
        [...new Set((staff.data ?? []).map((row) => row.user_id))].filter(
          (person) => person !== ctx.userId,
        ),
        {
          kind: "surat_hr_diajukan",
          title: `Permintaan ${header?.type_name.toLowerCase() ?? "surat"}`,
          body: `${header?.number ?? ""}, keperluan: ${parsedInput.purpose.slice(0, 120)}`,
          href: HREF(id),
          dedupeKey: `surat:${id}:diajukan`,
          email: true,
        },
      );
    }
    return { id };
  });

export const cancelLetterAction = employeeAction
  .inputSchema(letterIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_hr_letter", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Permintaan surat gagal dibatalkan");
    return { id: parsedInput.id };
  });

export const draftLetterAction = managerAction
  .inputSchema(letterIdSchema)
  .action(async ({ parsedInput }) => {
    const body = await draftLetterBody(parsedInput.id);
    if (body === null) throw new ActionError("Surat tidak ditemukan.");
    return { body };
  });

export const submitLetterAction = managerAction
  .inputSchema(letterSubmitSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_hr_letter", {
      p_id: parsedInput.id,
      p_body: parsedInput.body,
    });
    if (error) throw writeError(error, "Surat gagal diajukan");
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("surat_hr", parsedInput.id),
      letterHeader(parsedInput.id),
    ]);
    await notify(
      assignees.filter((person) => person !== ctx.userId),
      {
        kind: "persetujuan_baru",
        title: `${header?.type_name ?? "Surat"} ${header?.number ?? ""} menunggu persetujuan Anda`,
        body: "Periksa isi surat lalu setujui atau kembalikan.",
        href: "/portal/persetujuan",
        dedupeKey: `surat:${parsedInput.id}:menunggu:${Date.now().toString(36)}`,
        email: true,
      },
    );
    return { id: parsedInput.id };
  });

export const rejectLetterAction = managerAction
  .inputSchema(letterRejectSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("reject_hr_letter", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Permintaan surat gagal ditolak");
    const header = await letterHeader(parsedInput.id);
    if (header && header.requested_by !== ctx.userId) {
      await notify([header.requested_by], {
        kind: "surat_hr_diputuskan",
        title: `${header.type_name} ${header.number} ditolak`,
        body: parsedInput.note,
        href: HREF(parsedInput.id),
        dedupeKey: `surat:${parsedInput.id}:ditolak`,
        email: true,
      });
    }
    return { id: parsedInput.id };
  });

export const saveLetterTypeAction = templateAction
  .inputSchema(letterTypeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_hr_letter_type", {
      p_name: parsedInput.name,
      p_body: parsedInput.body,
      p_subject: parsedInput.subject,
      p_needs_assignment: parsedInput.needsAssignment,
      p_self_service: parsedInput.selfService,
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Template surat gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const removeLetterTypeAction = templateAction
  .inputSchema(letterIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_hr_letter_type", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Jenis surat gagal dihapus");
    return { id: parsedInput.id };
  });
