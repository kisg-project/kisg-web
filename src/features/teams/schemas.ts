import { z } from "zod";
import { PROJECT_ROLES, TEAM_KINDS } from "@/config/teams";

const optionalId = z
  .string()
  .optional()
  .transform((value) => value || null)
  .pipe(z.uuid().nullable());

export const teamSchema = z.object({
  id: optionalId,
  name: z
    .string()
    .trim()
    .min(2, "Nama tim minimal 2 karakter.")
    .max(60, "Nama tim maksimal 60 karakter."),
  kind: z.enum(TEAM_KINDS, "Pilih jenis tim."),
  leaderId: optionalId,
});
export type TeamInput = z.input<typeof teamSchema>;

export const teamMemberSchema = z.object({
  teamId: z.uuid(),
  userId: z.uuid("Pilih karyawan."),
  receivesLeads: z.boolean(),
});
export type TeamMemberInput = z.input<typeof teamMemberSchema>;

export const removeTeamMemberSchema = z.object({ teamId: z.uuid(), userId: z.uuid() });

export const teamIdSchema = z.object({ teamId: z.uuid() });

export const projectAssignmentSchema = z.object({
  projectId: z.uuid(),
  userId: z.uuid("Pilih karyawan."),
  role: z.enum(PROJECT_ROLES, "Pilih peran di proyek."),
});
export type ProjectAssignmentInput = z.input<typeof projectAssignmentSchema>;

export const removeProjectAssignmentSchema = z.object({ projectId: z.uuid(), userId: z.uuid() });
