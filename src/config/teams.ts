export const TEAM_KINDS = ["marketing", "lapangan"] as const;
export type TeamKind = (typeof TEAM_KINDS)[number];
export const TEAM_KIND_LABEL: Record<TeamKind, string> = {
  marketing: "Marketing",
  lapangan: "Lapangan",
};

export const PROJECT_ROLES = ["supervisor", "manager", "marketing"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];
export const PROJECT_ROLE_LABEL: Record<ProjectRole, string> = {
  manager: "Manajer",
  supervisor: "Pengawas",
  marketing: "Marketing",
};
export const PROJECT_ROLE_ORDER: readonly ProjectRole[] = ["manager", "supervisor", "marketing"];

export const TEAM_ADMIN_ROLES = ["owner", "admin"] as const;
