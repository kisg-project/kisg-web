"use server";

import { z } from "zod";
import { TRAINING_MANAGE_ROLES, TRAINING_ROLES } from "@/config/trainings";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  closeTrainingSchema,
  trainingCertificateSchema,
  trainingIdSchema,
  trainingParticipantsSchema,
  trainingProgramSchema,
  trainingRequestSchema,
  trainingResultSchema,
} from "./schemas";

const managerAction = roleActionClient(TRAINING_MANAGE_ROLES);
const employeeAction = roleActionClient(TRAINING_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data pelatihan tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

export const saveTrainingProgramAction = managerAction
  .inputSchema(trainingProgramSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_training_program", {
      p_title: parsedInput.title,
      p_kind: parsedInput.kind,
      p_organizer: parsedInput.organizer,
      p_starts_on: parsedInput.startsOn,
      p_ends_on: parsedInput.endsOn,
      p_cost: parsedInput.cost,
      p_location: parsedInput.location,
      p_description: parsedInput.description,
      ...(parsedInput.certificateTypeId
        ? { p_certificate_type: parsedInput.certificateTypeId }
        : {}),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Pelatihan gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const setTrainingParticipantsAction = managerAction
  .inputSchema(trainingParticipantsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("set_training_participants", {
      p_program: parsedInput.programId,
      p_users: parsedInput.userIds,
    });
    if (error) throw writeError(error, "Peserta gagal disimpan");
    return { added: z.number().parse(data) };
  });

export const recordTrainingResultAction = managerAction
  .inputSchema(trainingResultSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_training_result", {
      p_participant: parsedInput.participantId,
      p_attendance: parsedInput.attendance,
      ...(parsedInput.result ? { p_result: parsedInput.result } : {}),
      ...(parsedInput.score === null ? {} : { p_score: parsedInput.score }),
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Hasil pelatihan gagal disimpan");
    return { id: parsedInput.participantId };
  });

export const closeTrainingAction = managerAction
  .inputSchema(closeTrainingSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("close_training_program", {
      p_id: parsedInput.id,
      p_status: parsedInput.status,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Pelatihan gagal ditutup");
    return { id: parsedInput.id };
  });

export const addTrainingCertificateAction = employeeAction
  .inputSchema(trainingCertificateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("add_training_certificate", {
      p_participant: parsedInput.participantId,
      p_path: parsedInput.path,
      p_mime: parsedInput.mimeType,
      p_size: parsedInput.size,
      ...(parsedInput.number ? { p_number: parsedInput.number } : {}),
      ...(parsedInput.issuedOn ? { p_issued_on: parsedInput.issuedOn } : {}),
      ...(parsedInput.expiresOn ? { p_expires_on: parsedInput.expiresOn } : {}),
    });
    if (error) throw writeError(error, "Sertifikat pelatihan gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const submitTrainingRequestAction = employeeAction
  .inputSchema(trainingRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("submit_training_request", {
      p_title: parsedInput.title,
      p_kind: parsedInput.kind,
      p_organizer: parsedInput.organizer,
      p_starts_on: parsedInput.startsOn,
      p_ends_on: parsedInput.endsOn,
      p_reason: parsedInput.reason,
      p_cost: parsedInput.cost,
      p_location: parsedInput.location,
    });
    if (error) throw writeError(error, "Pengajuan pelatihan gagal dikirim");
    const id = z.uuid().parse(data);
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("pelatihan", id),
      createSupabaseAdminClient()
        .from("training_requests")
        .select("number, status")
        .eq("id", id)
        .maybeSingle(),
    ]);
    await notify(
      assignees.filter((person) => person !== ctx.userId),
      {
        kind: "persetujuan_baru",
        title: `Pengajuan pelatihan ${header.data?.number ?? ""} menunggu persetujuan Anda`,
        body: parsedInput.title,
        href: "/portal/persetujuan",
        dedupeKey: `pelatihan:${id}:diajukan`,
        email: true,
      },
    );
    return { id, status: header.data?.status ?? "menunggu" };
  });

export const cancelTrainingRequestAction = employeeAction
  .inputSchema(trainingIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_training_request", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Pengajuan gagal dibatalkan");
    return { id: parsedInput.id };
  });
