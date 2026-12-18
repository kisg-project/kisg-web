import { HR_ROLES } from "./hr";
import type { AppRole } from "./roles";

export const WARNING_LEVELS = ["sp1", "sp2", "sp3"] as const;
export type WarningLevel = (typeof WARNING_LEVELS)[number];
export const WARNING_LEVEL_LABEL: Record<WarningLevel, string> = {
  sp1: "SP1",
  sp2: "SP2",
  sp3: "SP3",
};
export const WARNING_LEVEL_TITLE: Record<WarningLevel, string> = {
  sp1: "Surat Peringatan Pertama",
  sp2: "Surat Peringatan Kedua",
  sp3: "Surat Peringatan Ketiga",
};

export const WARNING_STATUSES = [
  "draf",
  "menunggu",
  "ditolak",
  "terbit",
  "dicabut",
  "dibatalkan",
] as const;
export type WarningStatus = (typeof WARNING_STATUSES)[number];
export const WARNING_STATUS_LABEL: Record<WarningStatus, string> = {
  draf: "Draf",
  menunggu: "Menunggu persetujuan",
  ditolak: "Perlu perbaikan",
  terbit: "Terbit",
  dicabut: "Dicabut",
  dibatalkan: "Dibatalkan",
};
export const WARNING_OPEN_STATUSES: readonly WarningStatus[] = ["draf", "menunggu", "ditolak"];

export const WARNING_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const WARNING_ROLES: readonly AppRole[] = [
  ...HR_ROLES,
  "direktur",
  "general_manager",
  "marketing_manager",
  "marketing_supervisor",
  "site_manager",
  "site_supervisor",
  "finance_manager",
  "project_manager",
  "legal_manager",
  "estate_manager",
];

export const WARNING_MAX_EVIDENCE = 5;
export const WARNING_EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const WARNING_EVIDENCE_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;
export type WarningEvidenceType = (typeof WARNING_EVIDENCE_TYPES)[number];

export function nextWarningLevel(active: WarningLevel | null): WarningLevel {
  if (active === "sp1") return "sp2";
  if (active === "sp2" || active === "sp3") return "sp3";
  return "sp1";
}

export function warningLevelRank(level: WarningLevel): number {
  return WARNING_LEVELS.indexOf(level);
}
