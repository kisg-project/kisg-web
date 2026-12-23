import { HR_ROLES } from "./hr";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const ANNOUNCEMENT_AUDIENCES = ["semua", "departemen", "role", "lokasi"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];
export const ANNOUNCEMENT_AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  semua: "Semua karyawan",
  departemen: "Per departemen",
  role: "Per role",
  lokasi: "Per lokasi kerja",
};

export const ANNOUNCEMENT_MAX_FILES = 5;
export const ANNOUNCEMENT_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const ANNOUNCEMENT_FILE_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;
export type AnnouncementFileType = (typeof ANNOUNCEMENT_FILE_TYPES)[number];
export const ANNOUNCEMENT_FILE_PATH = "/portal/pengumuman/lampiran";
export const ANNOUNCEMENT_SCHEDULE_DAYS = 90;

export const ANNOUNCER_ROLES: readonly AppRole[] = HR_ROLES;
export const ANNOUNCEMENT_ROLES: readonly AppRole[] = PORTAL_ROLES;
