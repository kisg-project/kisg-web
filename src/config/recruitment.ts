export const APPLICATION_STATUSES = [
  "baru",
  "diproses",
  "wawancara",
  "penawaran",
  "diterima",
  "ditolak",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  baru: "Baru",
  diproses: "Seleksi berkas",
  wawancara: "Wawancara",
  penawaran: "Penawaran",
  diterima: "Diterima",
  ditolak: "Ditolak",
};
export const MANUAL_STAGES: readonly ApplicationStatus[] = [
  "baru",
  "diproses",
  "wawancara",
  "ditolak",
];

export const INTERVIEW_MODES = ["langsung", "online"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];
export const INTERVIEW_MODE_LABEL: Record<InterviewMode, string> = {
  langsung: "Tatap muka",
  online: "Online",
};

export const INTERVIEW_RESULTS = ["lolos", "tidak_lolos"] as const;
export type InterviewResult = (typeof INTERVIEW_RESULTS)[number];
export const INTERVIEW_RESULT_LABEL: Record<InterviewResult, string> = {
  lolos: "Lolos",
  tidak_lolos: "Tidak lolos",
};

export const RECRUITMENT_ROLES = ["owner", "admin", "hr_manager", "hr_staff"] as const;
export const HIRE_ROLES = ["owner", "admin"] as const;
