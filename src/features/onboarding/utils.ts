import { CHECKLIST_MANAGE_ROLES, PARTY_ROLES, type ChecklistParty } from "@/config/onboarding";
import type { AppRole } from "@/config/roles";

export interface Viewer {
  id: string;
  roles: readonly AppRole[];
}

export function managesChecklists(roles: readonly AppRole[]): boolean {
  return roles.some((role) => (CHECKLIST_MANAGE_ROLES as readonly AppRole[]).includes(role));
}

export function canToggleTask(
  task: { party: ChecklistParty; systemKey: string | null },
  subject: { userId: string; managerId: string | null },
  viewer: Viewer,
): boolean {
  if (task.systemKey) return false;
  if (managesChecklists(viewer.roles)) return true;
  if (task.party === "atasan") return subject.managerId === viewer.id;
  if (task.party === "karyawan") return subject.userId === viewer.id;
  return viewer.roles.some((role) => PARTY_ROLES[task.party].includes(role));
}
