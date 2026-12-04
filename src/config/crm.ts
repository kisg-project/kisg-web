export const LEAD_STAGES = [
  "baru",
  "dihubungi",
  "prospek",
  "jadwal_survei",
  "sudah_survei",
  "negosiasi",
  "booking_fee",
  "proses_berkas",
  "akad",
  "batal",
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  baru: "Baru",
  dihubungi: "Dihubungi",
  prospek: "Prospek",
  jadwal_survei: "Jadwal survei",
  sudah_survei: "Sudah survei",
  negosiasi: "Negosiasi",
  booking_fee: "Booking fee",
  proses_berkas: "Proses berkas",
  akad: "Akad",
  batal: "Batal",
};

export const LEAD_STAGE_TONE: Record<LeadStage, string> = {
  baru: "bg-info-100 text-info-800",
  dihubungi: "bg-violet-100 text-violet-700",
  prospek: "bg-violet-100 text-violet-700",
  jadwal_survei: "bg-orange-100 text-orange-700",
  sudah_survei: "bg-orange-100 text-orange-700",
  negosiasi: "bg-warning-100 text-warning-800",
  booking_fee: "bg-primary-100 text-primary-700",
  proses_berkas: "bg-primary-100 text-primary-700",
  akad: "bg-success-100 text-success-800",
  batal: "bg-danger-100 text-danger-700",
};

export const LEAD_SOURCES = [
  "website",
  "landing_page",
  "meta_lead_ads",
  "chat",
  "manual",
  "walk_in",
  "instagram",
  "whatsapp",
  "referral",
  "agen",
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  website: "Website",
  landing_page: "Landing page",
  meta_lead_ads: "Iklan Meta",
  chat: "Chat Jaka",
  manual: "Input marketing",
  walk_in: "Datang ke kantor",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  referral: "Referensi",
  agen: "Agen mitra",
};

export const MANUAL_LEAD_SOURCES = [
  "manual",
  "walk_in",
  "instagram",
  "whatsapp",
  "referral",
] as const satisfies readonly LeadSource[];

export const LEAD_ACTIVITY_TYPES = [
  "telepon",
  "whatsapp",
  "email",
  "survei",
  "pertemuan",
  "catatan",
  "perubahan_tahap",
  "dokumen",
  "sistem",
] as const;
export type LeadActivityType = (typeof LEAD_ACTIVITY_TYPES)[number];

export const LEAD_ACTIVITY_LABEL: Record<LeadActivityType, string> = {
  telepon: "Telepon",
  whatsapp: "WhatsApp",
  email: "Email",
  survei: "Survei",
  pertemuan: "Pertemuan",
  catatan: "Catatan",
  perubahan_tahap: "Tahap berubah",
  dokumen: "Dokumen",
  sistem: "Sistem",
};

export const LOGGABLE_ACTIVITIES = [
  "telepon",
  "whatsapp",
  "survei",
  "pertemuan",
  "catatan",
] as const satisfies readonly LeadActivityType[];

export const LEAD_ASSIGNMENT_REASONS = [
  "giliran",
  "manual",
  "sla_lewat",
  "tanpa_marketing",
  "dibuat_sendiri",
] as const;
export type LeadAssignmentReason = (typeof LEAD_ASSIGNMENT_REASONS)[number];

export const LEAD_ASSIGNMENT_LABEL: Record<LeadAssignmentReason, string> = {
  giliran: "Dibagi bergiliran",
  manual: "Dipindah manajer",
  sla_lewat: "Lewat batas respons, kembali ke antrean",
  tanpa_marketing: "Masuk antrean, tidak ada marketing yang bertugas",
  dibuat_sendiri: "Diinput marketing",
};

export const CRM_MANAGER_ROLES = ["owner", "admin", "marketing_manager"] as const;
export const DEFAULT_SLA_MINUTES = 30;
export const LEAD_WEIGHTS = [1, 2, 3, 4, 5] as const;
export const MAX_DAILY_LEAD_QUOTA = 200;

export const DISTRIBUTION_STATUSES = [
  "bertugas",
  "belum_clock_in",
  "sudah_pulang",
  "kuota_penuh",
  "tidak_menerima",
  "tidak_di_kantor",
] as const;
export type DistributionStatus = (typeof DISTRIBUTION_STATUSES)[number];

export const DISTRIBUTION_STATUS_LABEL: Record<DistributionStatus, string> = {
  bertugas: "Ikut giliran",
  belum_clock_in: "Belum clock in",
  sudah_pulang: "Sudah pulang",
  kuota_penuh: "Kuota hari ini penuh",
  tidak_menerima: "Tidak menerima lead",
  tidak_di_kantor: "Tidak di kantor",
};

export const LEAD_TEMPERATURES = ["panas", "hangat", "dingin"] as const;
export type LeadTemperature = (typeof LEAD_TEMPERATURES)[number];

export const LEAD_TEMPERATURE_LABEL: Record<LeadTemperature, string> = {
  panas: "Panas",
  hangat: "Hangat",
  dingin: "Dingin",
};

export const LEAD_TEMPERATURE_TONE: Record<LeadTemperature, string> = {
  panas: "bg-danger-100 text-danger-700",
  hangat: "bg-warning-100 text-warning-800",
  dingin: "bg-info-100 text-info-800",
};

export const LEAD_LOST_REASONS = [
  "harga",
  "lokasi",
  "kpr_ditolak",
  "dana_belum_siap",
  "beli_di_tempat_lain",
  "tidak_bisa_dihubungi",
  "batal_rencana",
  "lainnya",
] as const;
export type LeadLostReason = (typeof LEAD_LOST_REASONS)[number];

export const LEAD_LOST_REASON_LABEL: Record<LeadLostReason, string> = {
  harga: "Harga tidak cocok",
  lokasi: "Lokasi tidak cocok",
  kpr_ditolak: "KPR ditolak bank",
  dana_belum_siap: "Dana belum siap",
  beli_di_tempat_lain: "Beli di tempat lain",
  tidak_bisa_dihubungi: "Tidak bisa dihubungi",
  batal_rencana: "Batal rencana beli",
  lainnya: "Lainnya",
};

export const MAX_LEAD_TAGS = 10;
export const MAX_TAG_LENGTH = 30;
export const WA_PLACEHOLDERS = ["{nama}", "{proyek}", "{marketing}"] as const;

export const APPOINTMENT_KINDS = ["survei", "pertemuan"] as const;
export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number];
export const APPOINTMENT_KIND_LABEL: Record<AppointmentKind, string> = {
  survei: "Survei lokasi",
  pertemuan: "Janji temu",
};

export const APPOINTMENT_OUTCOMES = ["selesai", "tidak_datang", "batal"] as const;
export type AppointmentOutcome = (typeof APPOINTMENT_OUTCOMES)[number];
export type AppointmentStatus = "terjadwal" | AppointmentOutcome;
export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  terjadwal: "Terjadwal",
  selesai: "Selesai",
  tidak_datang: "Tidak datang",
  batal: "Dibatalkan",
};
