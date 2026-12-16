export const HR_ROLES = ["owner", "admin", "hr_manager", "hr_staff"] as const;
export const SENSITIVE_ROLES = ["owner", "finance", "finance_manager"] as const;

export const EMPLOYMENT_STATUSES = ["tetap", "kontrak", "percobaan", "harian", "magang"] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];
export const EMPLOYMENT_STATUS_LABEL: Record<EmploymentStatus, string> = {
  tetap: "Tetap",
  kontrak: "Kontrak",
  percobaan: "Masa percobaan",
  harian: "Harian",
  magang: "Magang",
};
export const EMPLOYMENT_NEEDS_END: readonly EmploymentStatus[] = ["kontrak", "percobaan", "magang"];

export const GENDERS = ["laki_laki", "perempuan"] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABEL: Record<Gender, string> = {
  laki_laki: "Laki-laki",
  perempuan: "Perempuan",
};

export const MARITAL_STATUSES = ["belum_kawin", "kawin", "cerai_hidup", "cerai_mati"] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export const MARITAL_STATUS_LABEL: Record<MaritalStatus, string> = {
  belum_kawin: "Belum kawin",
  kawin: "Kawin",
  cerai_hidup: "Cerai hidup",
  cerai_mati: "Cerai mati",
};

export const EDUCATION_LEVELS = [
  "sd",
  "smp",
  "sma",
  "d1",
  "d2",
  "d3",
  "d4",
  "s1",
  "s2",
  "s3",
] as const;
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];
export const EDUCATION_LEVEL_LABEL: Record<EducationLevel, string> = {
  sd: "SD",
  smp: "SMP",
  sma: "SMA atau SMK",
  d1: "D1",
  d2: "D2",
  d3: "D3",
  d4: "D4",
  s1: "S1",
  s2: "S2",
  s3: "S3",
};

export const FAMILY_RELATIONS = ["pasangan", "anak", "ayah", "ibu", "saudara", "lainnya"] as const;
export type FamilyRelation = (typeof FAMILY_RELATIONS)[number];
export const FAMILY_RELATION_LABEL: Record<FamilyRelation, string> = {
  pasangan: "Suami atau istri",
  anak: "Anak",
  ayah: "Ayah",
  ibu: "Ibu",
  saudara: "Saudara",
  lainnya: "Lainnya",
};

export const EMPLOYEE_DOCUMENT_KINDS = [
  "ktp",
  "kk",
  "npwp",
  "ijazah",
  "transkrip",
  "cv",
  "kontrak_kerja",
  "kartu_bpjs_kesehatan",
  "kartu_bpjs_ketenagakerjaan",
  "buku_rekening",
  "sim",
  "sertifikat",
  "surat_sehat",
  "lainnya",
] as const;
export type EmployeeDocumentKind = (typeof EMPLOYEE_DOCUMENT_KINDS)[number];
export const EMPLOYEE_DOCUMENT_LABEL: Record<EmployeeDocumentKind, string> = {
  ktp: "KTP",
  kk: "Kartu keluarga",
  npwp: "NPWP",
  ijazah: "Ijazah",
  transkrip: "Transkrip nilai",
  cv: "CV",
  kontrak_kerja: "Kontrak kerja",
  kartu_bpjs_kesehatan: "Kartu BPJS Kesehatan",
  kartu_bpjs_ketenagakerjaan: "Kartu BPJS Ketenagakerjaan",
  buku_rekening: "Buku rekening",
  sim: "SIM",
  sertifikat: "Sertifikat",
  surat_sehat: "Surat keterangan sehat",
  lainnya: "Dokumen lain",
};
export const EMPLOYEE_DOCUMENT_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;
export type EmployeeDocumentType = (typeof EMPLOYEE_DOCUMENT_TYPES)[number];
export const EMPLOYEE_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;
