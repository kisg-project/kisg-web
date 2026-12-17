"use server";

import { TEAM_ADMIN_ROLES } from "@/config/teams";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  projectAssignmentSchema,
  removeProjectAssignmentSchema,
  removeTeamMemberSchema,
  teamIdSchema,
  teamMemberSchema,
  teamSchema,
} from "./schemas";

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501") return new ActionError("Anda tidak bisa mengatur tim dan proyek.");
  if (error.code === "22023") return new ActionError(error.message);
  if (error.code === "23505") return new ActionError("Nama tim sudah dipakai.");
  return new Error(`${fallback}: ${error.message}`);
}

const ownerAction = roleActionClient(TEAM_ADMIN_ROLES);

export const saveTeamAction = ownerAction
  .inputSchema(teamSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_team", {
      p_name: parsedInput.name,
      p_kind: parsedInput.kind,
      p_id: parsedInput.id ?? undefined,
      p_leader: parsedInput.leaderId ?? undefined,
    });
    if (error) throw writeError(error, "Tim gagal disimpan");
    return { id: data };
  });

export const deleteTeamAction = ownerAction
  .inputSchema(teamIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_team", { p_team: parsedInput.teamId });
    if (error) throw writeError(error, "Tim gagal dihapus");
    return { deleted: true };
  });

export const setTeamMemberAction = ownerAction
  .inputSchema(teamMemberSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_team_member", {
      p_team: parsedInput.teamId,
      p_user: parsedInput.userId,
      p_receives_leads: parsedInput.receivesLeads,
    });
    if (error) throw writeError(error, "Anggota tim gagal disimpan");
    return { saved: true };
  });

export const removeTeamMemberAction = ownerAction
  .inputSchema(removeTeamMemberSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_team_member", {
      p_team: parsedInput.teamId,
      p_user: parsedInput.userId,
    });
    if (error) throw writeError(error, "Anggota tim gagal dikeluarkan");
    return { removed: true };
  });

export const assignToProjectAction = ownerAction
  .inputSchema(projectAssignmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("assign_to_project", {
      p_project: parsedInput.projectId,
      p_user: parsedInput.userId,
      p_role: parsedInput.role,
    });
    if (error) throw writeError(error, "Penugasan gagal disimpan");
    return { saved: true };
  });

export const removeProjectAssignmentAction = ownerAction
  .inputSchema(removeProjectAssignmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("project_assignments")
      .delete()
      .eq("project_id", parsedInput.projectId)
      .eq("user_id", parsedInput.userId)
      .select("user_id");
    if (error) throw writeError(error, "Penugasan gagal dihapus");
    if (data.length === 0) throw new ActionError("Penugasan tidak ditemukan.");
    return { removed: true };
  });
