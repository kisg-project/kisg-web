import { HR_ROLES } from "./hr";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const TRAINING_KINDS = ["internal", "eksternal"] as const;
export type TrainingKind = (typeof TRAINING_KINDS)[number];
export const TRAINING_KIND_LABEL: Record<TrainingKind, string> = {
  internal: "Internal",
  eksternal: "Eksternal",
};

export const TRAINING_STATUSES = ["terjadwal", "selesai", "dibatalkan"] as const;
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];
export const TRAINING_STATUS_LABEL: Record<TrainingStatus, string> = {
  terjadwal: "Terjadwal",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export const TRAINING_ATTENDANCES = ["terdaftar", "hadir", "tidak_hadir"] as const;
export type TrainingAttendance = (typeof TRAINING_ATTENDANCES)[number];
export const TRAINING_ATTENDANCE_LABEL: Record<TrainingAttendance, string> = {
  terdaftar: "Terdaftar",
  hadir: "Hadir",
  tidak_hadir: "Tidak hadir",
};

export const TRAINING_RESULTS = ["lulus", "tidak_lulus"] as const;
export type TrainingResult = (typeof TRAINING_RESULTS)[number];
export const TRAINING_RESULT_LABEL: Record<TrainingResult, string> = {
  lulus: "Lulus",
  tidak_lulus: "Tidak lulus",
};

export const TRAINING_REQUEST_STATUSES = [
  "menunggu",
  "disetujui",
  "ditolak",
  "dibatalkan",
] as const;
export type TrainingRequestStatus = (typeof TRAINING_REQUEST_STATUSES)[number];
export const TRAINING_REQUEST_STATUS_LABEL: Record<TrainingRequestStatus, string> = {
  menunggu: "Menunggu persetujuan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const TRAINING_MAX_COST = 1_000_000_000;
export const TRAINING_MAX_PARTICIPANTS = 200;
export const TRAINING_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const TRAINING_ROLES: readonly AppRole[] = PORTAL_ROLES;
