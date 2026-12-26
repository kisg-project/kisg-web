import type { AppRole } from "./roles";

export const PAYROLL_ROLES: readonly AppRole[] = ["owner", "finance", "finance_manager"];

export const PAYROLL_COMPONENT_KINDS = ["tambahan", "potongan"] as const;
export type PayrollComponentKind = (typeof PAYROLL_COMPONENT_KINDS)[number];
export const PAYROLL_COMPONENT_KIND_LABEL: Record<PayrollComponentKind, string> = {
  tambahan: "Tambahan",
  potongan: "Potongan",
};

export const PAYROLL_CALCS = ["tetap", "per_hadir", "persen_upah"] as const;
export type PayrollCalc = (typeof PAYROLL_CALCS)[number];
export const PAYROLL_CALC_LABEL: Record<PayrollCalc, string> = {
  tetap: "Tetap per bulan",
  per_hadir: "Per hari hadir",
  persen_upah: "Persen dari upah",
};

export const PAYROLL_LATE_MODES = ["per_menit", "per_kejadian"] as const;
export type PayrollLateMode = (typeof PAYROLL_LATE_MODES)[number];
export const PAYROLL_LATE_MODE_LABEL: Record<PayrollLateMode, string> = {
  per_menit: "Per menit dari upah harian",
  per_kejadian: "Nominal per kejadian",
};

export const BPJS_PROGRAMS = ["kesehatan", "jht", "jp", "jkk", "jkm"] as const;
export type BpjsProgram = (typeof BPJS_PROGRAMS)[number];
export const BPJS_PROGRAM_LABEL: Record<BpjsProgram, string> = {
  kesehatan: "BPJS Kesehatan",
  jht: "Jaminan Hari Tua",
  jp: "Jaminan Pensiun",
  jkk: "Jaminan Kecelakaan Kerja",
  jkm: "Jaminan Kematian",
};

export const PTKP_STATUSES = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"] as const;
export type PtkpStatus = (typeof PTKP_STATUSES)[number];

export const TER_CATEGORIES = ["A", "B", "C"] as const;
export type TerCategory = (typeof TER_CATEGORIES)[number];

export const PAYROLL_PERIOD_STATUSES = ["draf", "diajukan", "disetujui", "dibayar"] as const;
export type PayrollPeriodStatus = (typeof PAYROLL_PERIOD_STATUSES)[number];
export const PAYROLL_PERIOD_STATUS_LABEL: Record<PayrollPeriodStatus, string> = {
  draf: "Draf",
  diajukan: "Menunggu persetujuan",
  disetujui: "Disetujui",
  dibayar: "Dibayar",
};

export const PAYROLL_LINE_KINDS = ["pendapatan", "potongan", "perusahaan"] as const;
export type PayrollLineKind = (typeof PAYROLL_LINE_KINDS)[number];
export const PAYROLL_LINE_KIND_LABEL: Record<PayrollLineKind, string> = {
  pendapatan: "Pendapatan",
  potongan: "Potongan",
  perusahaan: "Iuran perusahaan",
};

export const EMPLOYEE_LOAN_STATUSES = [
  "menunggu",
  "disetujui",
  "ditolak",
  "dibatalkan",
  "lunas",
] as const;
export type EmployeeLoanStatus = (typeof EMPLOYEE_LOAN_STATUSES)[number];
export const EMPLOYEE_LOAN_STATUS_LABEL: Record<EmployeeLoanStatus, string> = {
  menunggu: "Menunggu persetujuan",
  disetujui: "Berjalan",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
  lunas: "Lunas",
};

export const PPH21_SCHEMES = ["A", "B", "C", "pasal17"] as const;
export type Pph21Scheme = (typeof PPH21_SCHEMES)[number];
export const PPH21_SCHEME_LABEL: Record<Pph21Scheme, string> = {
  A: "TER kategori A",
  B: "TER kategori B",
  C: "TER kategori C",
  pasal17: "Tarif pasal 17 (tahunan)",
};
