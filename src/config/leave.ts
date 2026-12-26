import { HR_ROLES } from "./hr";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const LEAVE_STATUSES = ["menunggu", "disetujui", "ditolak", "dibatalkan"] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  menunggu: "Menunggu persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const LEAVE_HALVES = ["pagi", "siang"] as const;
export type LeaveHalf = (typeof LEAVE_HALVES)[number];
export const LEAVE_HALF_LABEL: Record<LeaveHalf, string> = {
  pagi: "Setengah hari pagi",
  siang: "Setengah hari siang",
};

export const LEAVE_ATTACHMENT_RULES = ["tidak", "lebih_dari_sehari", "wajib"] as const;
export type LeaveAttachmentRule = (typeof LEAVE_ATTACHMENT_RULES)[number];
export const LEAVE_ATTACHMENT_RULE_LABEL: Record<LeaveAttachmentRule, string> = {
  tidak: "Tanpa lampiran",
  lebih_dari_sehari: "Lampiran wajib bila lebih dari 1 hari",
  wajib: "Lampiran wajib",
};

export const LEAVE_DAY_BASES = ["hari_kerja", "kalender"] as const;
export type LeaveDayBasis = (typeof LEAVE_DAY_BASES)[number];
export const LEAVE_DAY_BASIS_LABEL: Record<LeaveDayBasis, string> = {
  hari_kerja: "Hari kerja",
  kalender: "Hari kalender",
};

export const LEAVE_GRANT_KINDS = ["tahunan", "sisa_tahun_lalu", "penyesuaian"] as const;
export type LeaveGrantKind = (typeof LEAVE_GRANT_KINDS)[number];
export const LEAVE_GRANT_KIND_LABEL: Record<LeaveGrantKind, string> = {
  tahunan: "Hak cuti tahunan",
  sisa_tahun_lalu: "Sisa cuti tahun lalu",
  penyesuaian: "Tambahan dari HR",
};

export const HOLIDAY_KINDS = ["libur_nasional", "cuti_bersama", "libur_perusahaan"] as const;
export type HolidayKind = (typeof HOLIDAY_KINDS)[number];
export const HOLIDAY_KIND_LABEL: Record<HolidayKind, string> = {
  libur_nasional: "Libur nasional",
  cuti_bersama: "Cuti bersama",
  libur_perusahaan: "Libur perusahaan",
};

export const LEAVE_ATTACHMENT_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;
export const LEAVE_ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;

export const LEAVE_ROLES: readonly AppRole[] = PORTAL_ROLES;
export const LEAVE_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const LEAVE_RULE_ROLES = [
  "owner",
  "admin",
  "hr_manager",
] as const satisfies readonly AppRole[];
