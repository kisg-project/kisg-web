import "server-only";
import { PROJECT_ROLE_ORDER, type ProjectRole, type TeamKind } from "@/config/teams";
import type { AppRole } from "@/config/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface BoardPerson {
  id: string;
  name: string;
  roles: AppRole[];
  teamId: string | null;
}

export interface BoardTeam {
  id: string;
  name: string;
  kind: TeamKind;
  leaderId: string | null;
  members: { id: string; name: string; receivesLeads: boolean }[];
}

export interface BoardProject {
  id: string;
  name: string;
  assignments: { userId: string; name: string; role: ProjectRole }[];
}

export interface TeamBoard {
  teams: BoardTeam[];
  projects: BoardProject[];
  people: BoardPerson[];
}

const EXTERNAL_ROLES: readonly AppRole[] = ["cms", "agen"];

export async function getTeamBoard(): Promise<TeamBoard> {
  const supabase = await createSupabaseServerClient();
  const [profiles, roles, teams, members, projects, assignments] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("user_roles").select("user_id, role"),
    supabase.from("teams").select("id, name, kind, leader_id").is("deleted_at", null).order("name"),
    supabase.from("team_members").select("team_id, user_id, receives_leads"),
    supabase
      .from("projects")
      .select("id, name")
      .is("deleted_at", null)
      .order("sort_order")
      .order("name"),
    supabase.from("project_assignments").select("project_id, user_id, role_on_project"),
  ]);
  for (const result of [profiles, roles, teams, members, projects, assignments]) {
    if (result.error) throw new Error(`Tim dan proyek gagal dimuat: ${result.error.message}`);
  }
  const rolesOf = new Map<string, AppRole[]>();
  for (const row of roles.data ?? []) {
    rolesOf.set(row.user_id, [...(rolesOf.get(row.user_id) ?? []), row.role]);
  }
  const teamOf = new Map((members.data ?? []).map((row) => [row.user_id, row.team_id]));
  const people = (profiles.data ?? [])
    .map((row) => ({
      id: row.id,
      name: row.full_name,
      roles: rolesOf.get(row.id) ?? [],
      teamId: teamOf.get(row.id) ?? null,
    }))
    .filter(
      (person) =>
        person.roles.length > 0 && person.roles.some((role) => !EXTERNAL_ROLES.includes(role)),
    );
  const nameOf = new Map(people.map((person) => [person.id, person.name]));
  return {
    people,
    teams: (teams.data ?? []).map((team) => ({
      id: team.id,
      name: team.name,
      kind: team.kind,
      leaderId: team.leader_id,
      members: (members.data ?? [])
        .filter((row) => row.team_id === team.id && nameOf.has(row.user_id))
        .map((row) => ({
          id: row.user_id,
          name: nameOf.get(row.user_id) ?? "",
          receivesLeads: row.receives_leads,
        }))
        .sort(
          (a, b) =>
            Number(b.id === team.leader_id) - Number(a.id === team.leader_id) ||
            a.name.localeCompare(b.name, "id"),
        ),
    })),
    projects: (projects.data ?? []).map((project) => ({
      id: project.id,
      name: project.name,
      assignments: (assignments.data ?? [])
        .filter((row) => row.project_id === project.id && nameOf.has(row.user_id))
        .map((row) => ({
          userId: row.user_id,
          name: nameOf.get(row.user_id) ?? "",
          role: row.role_on_project,
        }))
        .sort(
          (a, b) =>
            PROJECT_ROLE_ORDER.indexOf(a.role) - PROJECT_ROLE_ORDER.indexOf(b.role) ||
            a.name.localeCompare(b.name, "id"),
        ),
    })),
  };
}
