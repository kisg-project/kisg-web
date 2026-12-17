import type { AppRole } from "./roles";
import type { EmploymentStatus } from "./hr";

export const CONTRACT_STATUSES = [
  "draf",
  "menunggu",
  "ditolak",
  "disetujui",
  "ditandatangani",
  "terjadwal",
  "berlaku",
  "diganti",
  "dibatalkan",
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  draf: "Draf",
  menunggu: "Menunggu persetujuan",
  ditolak: "Perlu perbaikan",
  disetujui: "Menunggu tanda tangan karyawan",
  ditandatangani: "Menunggu meterai",
  terjadwal: "Terjadwal",
  berlaku: "Berlaku",
  diganti: "Riwayat",
  dibatalkan: "Dibatalkan",
};
export const CONTRACT_OPEN_STATUSES: readonly ContractStatus[] = [
  "draf",
  "menunggu",
  "ditolak",
  "disetujui",
  "ditandatangani",
  "terjadwal",
];

export const CONTRACT_MANAGE_ROLES = [
  "owner",
  "admin",
  "hr_manager",
  "hr_staff",
] as const satisfies readonly AppRole[];
export const CONTRACT_TEMPLATE_ROLES = [
  "owner",
  "admin",
  "hr_manager",
] as const satisfies readonly AppRole[];
export const CONTRACT_READ_ROLES = [
  ...CONTRACT_MANAGE_ROLES,
  "finance",
  "finance_manager",
] as const satisfies readonly AppRole[];

export const CONTRACT_MAX_MONTHS: Partial<Record<EmploymentStatus, number>> = {
  kontrak: 60,
  percobaan: 3,
  magang: 12,
};

export const CONTRACT_SALARY_LABEL: Record<EmploymentStatus, string> = {
  tetap: "Gaji pokok per bulan",
  kontrak: "Gaji pokok per bulan",
  percobaan: "Gaji pokok per bulan",
  harian: "Upah per hari",
  magang: "Uang saku per bulan",
};

export const CONTRACT_PLACEHOLDERS = [
  { key: "nama", label: "Nama karyawan" },
  { key: "nip", label: "NIP" },
  { key: "jabatan", label: "Jabatan" },
  { key: "lokasi", label: "Lokasi kerja" },
  { key: "mulai", label: "Tanggal mulai" },
  { key: "berakhir", label: "Tanggal berakhir" },
  { key: "gaji", label: "Gaji atau upah" },
  { key: "tunjangan", label: "Tunjangan tetap" },
  { key: "perusahaan", label: "Nama perusahaan" },
] as const;
export type ContractPlaceholder = (typeof CONTRACT_PLACEHOLDERS)[number]["key"];

export const CONTRACT_MAX_CLAUSES = 30;
export const CONTRACT_PDF_MAX_BYTES = 5 * 1024 * 1024;
