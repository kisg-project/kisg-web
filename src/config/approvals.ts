export const APPROVAL_DECISIONS = ["disetujui", "ditolak"] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

export const APPROVAL_DOC_TYPES = [
  "absen_luar_lokasi",
  "koreksi_absen",
  "spr",
  "ppjb",
  "pembatalan",
  "pindah_unit",
  "diskon",
  "alih_nama",
  "analisa_konsumen",
  "daftar_harga",
  "kontrak_kerja",
  "mutasi_karyawan",
  "surat_peringatan",
  "pelatihan",
  "surat_hr",
  "cuti",
  "lembur",
  "kasbon",
] as const;
export type ApprovalDocType = (typeof APPROVAL_DOC_TYPES)[number];

export const APPROVAL_DOC_LABEL: Record<ApprovalDocType, string> = {
  absen_luar_lokasi: "Absen di luar lokasi",
  koreksi_absen: "Koreksi jam pulang",
  spr: "Surat Pemesanan Rumah (SPR)",
  ppjb: "Perjanjian Pengikatan Jual Beli (PPJB)",
  pembatalan: "Pembatalan booking",
  pindah_unit: "Pindah unit",
  diskon: "Diskon harga",
  alih_nama: "Alih nama pembeli",
  analisa_konsumen: "Analisa konsumen",
  daftar_harga: "Daftar harga",
  kontrak_kerja: "Kontrak kerja",
  mutasi_karyawan: "Mutasi karyawan",
  surat_peringatan: "Surat peringatan",
  pelatihan: "Pengajuan pelatihan",
  surat_hr: "Surat HR",
  cuti: "Cuti dan izin",
  lembur: "Lembur",
  kasbon: "Kasbon",
};

export const APPROVAL_DOC_HAS_AMOUNT: Record<ApprovalDocType, boolean> = {
  absen_luar_lokasi: false,
  koreksi_absen: false,
  spr: true,
  ppjb: true,
  pembatalan: true,
  pindah_unit: true,
  diskon: true,
  alih_nama: true,
  analisa_konsumen: true,
  daftar_harga: false,
  kontrak_kerja: false,
  mutasi_karyawan: false,
  surat_peringatan: false,
  pelatihan: true,
  surat_hr: false,
  cuti: false,
  lembur: false,
  kasbon: true,
};

export const APPROVAL_STEP_KINDS = ["atasan", "jabatan"] as const;
export type ApprovalStepKind = (typeof APPROVAL_STEP_KINDS)[number];

export const APPROVAL_STEP_KIND_LABEL: Record<ApprovalStepKind, string> = {
  atasan: "Atasan langsung",
  jabatan: "Jabatan tertentu",
};

export const APPROVAL_TASK_STATUSES = [
  "menunggu",
  "disetujui",
  "ditolak",
  "dilewati",
  "dieskalasi",
  "dibatalkan",
] as const;
export type ApprovalTaskStatus = (typeof APPROVAL_TASK_STATUSES)[number];

export const APPROVAL_TASK_STATUS_LABEL: Record<ApprovalTaskStatus, string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dilewati: "Dilewati",
  dieskalasi: "Naik ke atasan",
  dibatalkan: "Selesai",
};

export const APPROVAL_MAX_STEPS = 8;
export const AWAY_MAX_DAYS = 90;

export const APPROVAL_DECISION_LABEL: Record<ApprovalDecision, string> = {
  disetujui: "Disetujui",
  ditolak: "Ditolak",
};

export const SIGNATURE_METHOD_LABEL = {
  biometrik: "Sidik jari perangkat terdaftar",
  wajah: "Verifikasi wajah terdaftar",
  cadangan: "Password (metode cadangan)",
  password: "Password",
} as const;

export const SIGNATURE_ATTEMPTS = 5;

export function verificationPath(code: string): string {
  return `/verifikasi/${code}`;
}

export function carriesCompanyStamp(decision: ApprovalDecision): boolean {
  return decision === "disetujui";
}
