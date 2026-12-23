import { HR_ROLES } from "./hr";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const LETTER_STATUSES = [
  "diajukan",
  "menunggu",
  "dikembalikan",
  "terbit",
  "ditolak",
  "dibatalkan",
] as const;
export type LetterStatus = (typeof LETTER_STATUSES)[number];
export const LETTER_STATUS_LABEL: Record<LetterStatus, string> = {
  diajukan: "Diperiksa HR",
  menunggu: "Menunggu persetujuan",
  dikembalikan: "Perlu perbaikan",
  terbit: "Terbit",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const LETTER_SUBJECTS = ["aktif", "keluar", "semua"] as const;
export type LetterSubject = (typeof LETTER_SUBJECTS)[number];
export const LETTER_SUBJECT_LABEL: Record<LetterSubject, string> = {
  aktif: "Karyawan aktif",
  keluar: "Karyawan yang sudah keluar",
  semua: "Semua karyawan",
};

export const LETTER_PLACEHOLDERS = [
  { key: "nama", label: "Nama karyawan" },
  { key: "nip", label: "NIP" },
  { key: "jabatan", label: "Jabatan utama" },
  { key: "departemen", label: "Departemen" },
  { key: "status", label: "Status kerja" },
  { key: "mulai", label: "Tanggal masuk" },
  { key: "berakhir", label: "Tanggal keluar" },
  { key: "gaji", label: "Gaji pokok dan tunjangan tetap" },
  { key: "keperluan", label: "Keperluan" },
  { key: "tujuan", label: "Tempat tugas" },
  { key: "tugas_mulai", label: "Tanggal mulai tugas" },
  { key: "tugas_selesai", label: "Tanggal selesai tugas" },
  { key: "perusahaan", label: "Nama perusahaan" },
] as const;
export type LetterPlaceholder = (typeof LETTER_PLACEHOLDERS)[number]["key"];

export const LETTER_MANAGE_ROLES: readonly AppRole[] = HR_ROLES;
export const LETTER_TEMPLATE_ROLES = [
  "owner",
  "admin",
  "hr_manager",
] as const satisfies readonly AppRole[];
export const LETTER_ROLES: readonly AppRole[] = PORTAL_ROLES;
