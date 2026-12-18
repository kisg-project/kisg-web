import { HR_ROLES } from "./hr";
import type { AppRole } from "./roles";

export const CERTIFICATE_STATUSES = ["belum_ada", "habis", "segera_habis", "berlaku"] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];
export const CERTIFICATE_STATUS_LABEL: Record<CertificateStatus, string> = {
  belum_ada: "Belum ada",
  habis: "Habis",
  segera_habis: "Segera habis",
  berlaku: "Berlaku",
};
export const CERTIFICATE_STATUS_TONE: Record<CertificateStatus, string> = {
  belum_ada: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
  habis: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
  segera_habis: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
  berlaku: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
};

export const CERTIFICATE_WARNING_DAYS = 60;
export const CERTIFICATE_MAX_PER_POSITION = 20;
export const CERTIFICATE_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const CERTIFICATE_ROLES: readonly AppRole[] = [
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

export function isCertificateStatus(value: string): value is CertificateStatus {
  return (CERTIFICATE_STATUSES as readonly string[]).includes(value);
}

export function needsAttention(status: CertificateStatus): boolean {
  return status !== "berlaku";
}
