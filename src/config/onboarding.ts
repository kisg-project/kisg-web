import type { AppRole } from "./roles";

export const CHECKLIST_KINDS = ["onboarding", "offboarding"] as const;
export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];
export const CHECKLIST_KIND_LABEL: Record<ChecklistKind, string> = {
  onboarding: "Onboarding",
  offboarding: "Offboarding",
};

export const CHECKLIST_PARTIES = ["hr", "keuangan", "it", "atasan", "karyawan"] as const;
export type ChecklistParty = (typeof CHECKLIST_PARTIES)[number];
export const CHECKLIST_PARTY_LABEL: Record<ChecklistParty, string> = {
  hr: "HR",
  keuangan: "Keuangan",
  it: "IT dan umum",
  atasan: "Atasan langsung",
  karyawan: "Karyawan",
};

export const CHECKLIST_STATUSES = ["berjalan", "selesai", "dibatalkan"] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];
export const CHECKLIST_STATUS_LABEL: Record<ChecklistStatus, string> = {
  berjalan: "Berjalan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export const OFFBOARDING_REASONS = [
  "resign",
  "kontrak_selesai",
  "phk",
  "pensiun",
  "meninggal",
  "lainnya",
] as const;
export type OffboardingReason = (typeof OFFBOARDING_REASONS)[number];
export const OFFBOARDING_REASON_LABEL: Record<OffboardingReason, string> = {
  resign: "Mengundurkan diri",
  kontrak_selesai: "Kontrak selesai",
  phk: "Pemutusan hubungan kerja",
  pensiun: "Pensiun",
  meninggal: "Meninggal dunia",
  lainnya: "Lainnya",
};

export const EXIT_REASONS = [
  "gaji",
  "karier",
  "atasan",
  "beban_kerja",
  "lingkungan",
  "lokasi",
  "keluarga",
  "pendidikan",
  "kesehatan",
  "lainnya",
] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];
export const EXIT_REASON_LABEL: Record<ExitReason, string> = {
  gaji: "Gaji dan tunjangan",
  karier: "Pengembangan karier",
  atasan: "Hubungan dengan atasan",
  beban_kerja: "Beban kerja",
  lingkungan: "Lingkungan kerja",
  lokasi: "Lokasi kerja",
  keluarga: "Alasan keluarga",
  pendidikan: "Melanjutkan pendidikan",
  kesehatan: "Kesehatan",
  lainnya: "Lainnya",
};

export const CHECKLIST_MANAGE_ROLES = [
  "owner",
  "admin",
  "hr_manager",
  "hr_staff",
] as const satisfies readonly AppRole[];

export const CHECKLIST_ROLES = [
  ...CHECKLIST_MANAGE_ROLES,
  "finance",
  "finance_manager",
  "ga_staff",
] as const satisfies readonly AppRole[];

export const PARTY_ROLES: Record<ChecklistParty, readonly AppRole[]> = {
  hr: [],
  keuangan: ["finance", "finance_manager"],
  it: ["ga_staff"],
  atasan: [],
  karyawan: [],
};
