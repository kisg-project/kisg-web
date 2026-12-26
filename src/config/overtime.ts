import { HR_ROLES } from "./hr";
import { LEAVE_RULE_ROLES } from "./leave";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const OVERTIME_STATUSES = ["menunggu", "disetujui", "ditolak", "dibatalkan"] as const;
export type OvertimeStatus = (typeof OVERTIME_STATUSES)[number];
export const OVERTIME_STATUS_LABEL: Record<OvertimeStatus, string> = {
  menunggu: "Menunggu persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const OVERTIME_DAY_KINDS = ["hari_kerja", "hari_libur"] as const;
export type OvertimeDayKind = (typeof OVERTIME_DAY_KINDS)[number];
export const OVERTIME_DAY_KIND_LABEL: Record<OvertimeDayKind, string> = {
  hari_kerja: "Hari kerja",
  hari_libur: "Hari libur",
};

export const OVERTIME_ROUND_OPTIONS = [1, 15, 30, 60] as const;
export type OvertimeRound = (typeof OVERTIME_ROUND_OPTIONS)[number];
export const OVERTIME_ROUND_LABEL: Record<OvertimeRound, string> = {
  1: "Per menit",
  15: "Per 15 menit",
  30: "Per 30 menit",
  60: "Per jam",
};

export const OVERTIME_WAGE_DIVISOR = 173;

export const OVERTIME_ROLES: readonly AppRole[] = PORTAL_ROLES;
export const OVERTIME_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const OVERTIME_RULE_ROLES = LEAVE_RULE_ROLES;
export const OVERTIME_WAGE_ROLES = [
  ...HR_ROLES,
  "finance",
  "finance_manager",
] as const satisfies readonly AppRole[];
