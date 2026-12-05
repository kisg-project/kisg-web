export const PAYMENT_METHODS = ["cash_keras", "cash_bertahap", "kpr", "inhouse"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash_keras: "Cash keras",
  cash_bertahap: "Cash bertahap",
  kpr: "KPR bank",
  inhouse: "Cicilan inhouse",
};

export const BOOKING_FEE_STATUSES = [
  "menunggu_bukti",
  "menunggu_verifikasi",
  "terverifikasi",
  "ditolak",
] as const;
export type BookingFeeStatus = (typeof BOOKING_FEE_STATUSES)[number];

export const BOOKING_FEE_STATUS_META: Record<BookingFeeStatus, { label: string; tone: string }> = {
  menunggu_bukti: { label: "Menunggu bukti", tone: "bg-warning-100 text-warning-800" },
  menunggu_verifikasi: { label: "Dicek keuangan", tone: "bg-info-100 text-info-800" },
  terverifikasi: { label: "Booking fee diterima", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Bukti ditolak", tone: "bg-danger-100 text-danger-700" },
};

export const DEAL_STATUSES = ["booking", "spr", "ppjb", "akad", "serah_terima", "batal"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const DEAL_STATUS_LABEL: Record<DealStatus, string> = {
  booking: "Booking",
  spr: "SPR",
  ppjb: "PPJB",
  akad: "Akad",
  serah_terima: "Serah terima",
  batal: "Batal",
};

export const BOOKING_ROLES = ["owner", "admin", "marketing_manager", "marketing"] as const;
export const BOOKING_MANAGER_ROLES = ["owner", "admin", "marketing_manager"] as const;
export const BOOKING_FINANCE_ROLES = ["owner", "finance", "finance_manager"] as const;

export const SCHEDULE_KIND_LABEL = {
  booking_fee: "Booking fee",
  uang_muka: "Uang muka",
  angsuran: "Angsuran",
  pelunasan: "Pelunasan",
  pencairan_kpr: "Pencairan KPR",
} as const;
export type ScheduleKind = keyof typeof SCHEDULE_KIND_LABEL;

export const INSTALLMENT_STATUS_META = {
  belum_bayar: { label: "Belum dibayar", tone: "bg-neutral-100 text-neutral-700" },
  sebagian: { label: "Dibayar sebagian", tone: "bg-warning-100 text-warning-800" },
  lunas: { label: "Lunas", tone: "bg-success-100 text-success-800" },
} as const;
export type InstallmentStatus = keyof typeof INSTALLMENT_STATUS_META;

export const CUSTOMER_PAYMENT_STATUS_META = {
  menunggu_verifikasi: { label: "Dicek keuangan", tone: "bg-info-100 text-info-800" },
  diterima: { label: "Diterima", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Ditolak", tone: "bg-danger-100 text-danger-700" },
} as const;
export type CustomerPaymentStatus = keyof typeof CUSTOMER_PAYMENT_STATUS_META;

export const CUSTOMER_DOCUMENT_KINDS = [
  "ktp",
  "ktp_pasangan",
  "kk",
  "surat_nikah",
  "npwp",
  "slip_gaji",
  "sk_kerja",
  "rekening_koran",
  "izin_usaha",
  "lainnya",
] as const;
export type CustomerDocumentKind = (typeof CUSTOMER_DOCUMENT_KINDS)[number];

export const CUSTOMER_DOCUMENT_LABEL: Record<CustomerDocumentKind, string> = {
  ktp: "KTP",
  ktp_pasangan: "KTP pasangan",
  kk: "Kartu keluarga",
  surat_nikah: "Surat nikah",
  npwp: "NPWP",
  slip_gaji: "Slip gaji",
  sk_kerja: "Surat keterangan kerja",
  rekening_koran: "Rekening koran",
  izin_usaha: "Izin usaha",
  lainnya: "Berkas lain",
};

export const CUSTOMER_DOCUMENT_STATUS_META = {
  menunggu_cek: { label: "Menunggu dicek", tone: "bg-info-100 text-info-800" },
  valid: { label: "Valid", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Ditolak", tone: "bg-danger-100 text-danger-700" },
} as const;
export type CustomerDocumentStatus = keyof typeof CUSTOMER_DOCUMENT_STATUS_META;

export const REQUIRED_CUSTOMER_DOCUMENTS: Record<PaymentMethod | "umum", CustomerDocumentKind[]> = {
  umum: ["ktp", "kk", "npwp"],
  cash_keras: ["ktp", "kk", "npwp"],
  cash_bertahap: ["ktp", "kk", "npwp"],
  kpr: ["ktp", "kk", "npwp", "slip_gaji", "sk_kerja", "rekening_koran"],
  inhouse: ["ktp", "kk", "npwp", "slip_gaji", "rekening_koran"],
};

export const CUSTOMER_DOCUMENT_UPLOAD_ROLES = BOOKING_ROLES;
export const CUSTOMER_DOCUMENT_REVIEW_ROLES = [
  "owner",
  "admin",
  "marketing_manager",
  "finance",
  "finance_manager",
] as const;

export const KPR_STAGES = [
  "berkas",
  "slik",
  "appraisal",
  "sp3k",
  "akad_kredit",
  "pencairan",
  "selesai",
  "ditolak",
  "batal",
] as const;
export type KprStage = (typeof KPR_STAGES)[number];
export const KPR_FLOW = [
  "berkas",
  "slik",
  "appraisal",
  "sp3k",
  "akad_kredit",
] as const satisfies readonly KprStage[];

export const KPR_STAGE_META: Record<KprStage, { label: string; tone: string }> = {
  berkas: { label: "Pengumpulan berkas", tone: "bg-neutral-100 text-neutral-700" },
  slik: { label: "BI checking atau SLIK", tone: "bg-info-100 text-info-800" },
  appraisal: { label: "Appraisal", tone: "bg-info-100 text-info-800" },
  sp3k: { label: "SP3K terbit", tone: "bg-violet-100 text-violet-700" },
  akad_kredit: { label: "Akad kredit", tone: "bg-amber-100 text-amber-800" },
  pencairan: { label: "Pencairan", tone: "bg-warning-100 text-warning-800" },
  selesai: { label: "Selesai", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Ditolak bank", tone: "bg-danger-100 text-danger-700" },
  batal: { label: "Dibatalkan", tone: "bg-neutral-100 text-neutral-600" },
};

export const KPR_DISBURSEMENT_KIND_LABEL = { termin: "Termin", retensi: "Retensi" } as const;
export type KprDisbursementKind = keyof typeof KPR_DISBURSEMENT_KIND_LABEL;

export const KPR_CREATE_ROLES = [
  "owner",
  "admin",
  "marketing_manager",
  "marketing",
  "kpr_officer",
] as const;
export const PROMO_VIEW_ROLES = [
  "owner",
  "admin",
  "marketing_manager",
  "marketing",
  "finance",
] as const;
export const KPR_MANAGE_ROLES = ["owner", "admin", "marketing_manager", "kpr_officer"] as const;
export const KPR_VIEW_ROLES = [
  "owner",
  "admin",
  "marketing_manager",
  "marketing",
  "kpr_officer",
  "finance",
  "finance_manager",
] as const;

export const EMPLOYMENT_TYPES = [
  "karyawan_tetap",
  "karyawan_kontrak",
  "wiraswasta",
  "profesional",
  "lainnya",
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  karyawan_tetap: "Karyawan tetap",
  karyawan_kontrak: "Karyawan kontrak",
  wiraswasta: "Wiraswasta",
  profesional: "Profesional",
  lainnya: "Lainnya",
};

export const MARITAL_STATUSES = ["lajang", "menikah", "cerai"] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export const MARITAL_LABEL: Record<MaritalStatus, string> = {
  lajang: "Belum menikah",
  menikah: "Menikah",
  cerai: "Cerai",
};

export const RECOMMENDATION_LABEL: Record<PaymentMethod | "belum_layak", string> = {
  ...PAYMENT_METHOD_LABEL,
  belum_layak: "Belum layak",
};

export const ANALYSIS_STATUS_META = {
  menunggu: { label: "Menunggu persetujuan", tone: "bg-warning-100 text-warning-800" },
  disetujui: { label: "Disetujui", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Ditolak", tone: "bg-danger-100 text-danger-700" },
} as const;
