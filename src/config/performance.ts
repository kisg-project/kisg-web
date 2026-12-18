import { HR_ROLES } from "./hr";
import { PORTAL_ROLES, type AppRole } from "./roles";

export const PERFORMANCE_ROLES: readonly AppRole[] = PORTAL_ROLES.filter(
  (role) => role !== "admin",
);
export const PERFORMANCE_HR_ROLES: readonly AppRole[] = HR_ROLES;
export const COMPETENCY_TEMPLATE_ROLES: readonly AppRole[] = ["owner", "admin", "hr_manager"];
export const PERFORMANCE_WEIGHT_ROLES: readonly AppRole[] = ["owner"];

export const REVIEW_STATUSES = [
  "sasaran",
  "penilaian_diri",
  "penilaian_atasan",
  "peninjauan_hr",
  "selesai",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  sasaran: "Penyusunan sasaran",
  penilaian_diri: "Penilaian diri",
  penilaian_atasan: "Penilaian atasan",
  peninjauan_hr: "Peninjauan HR",
  selesai: "Selesai",
};

export const CYCLE_STATUSES = ["berjalan", "ditutup"] as const;
export type CycleStatus = (typeof CYCLE_STATUSES)[number];

export const ITEM_KINDS = ["sasaran", "kompetensi"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const SCORES = [1, 2, 3, 4, 5] as const;
export type Score = (typeof SCORES)[number];
export const SCORE_LABEL: Record<Score, string> = {
  1: "Jauh di bawah harapan",
  2: "Di bawah harapan",
  3: "Sesuai harapan",
  4: "Di atas harapan",
  5: "Jauh di atas harapan",
};

export const GRADES = ["A", "B", "C", "D", "E"] as const;
export type Grade = (typeof GRADES)[number];
export const GRADE_LABEL: Record<Grade, string> = {
  A: "Istimewa",
  B: "Baik",
  C: "Cukup",
  D: "Kurang",
  E: "Sangat kurang",
};
export const GRADE_FLOOR: Record<Exclude<Grade, "E">, number> = { A: 4.5, B: 3.5, C: 2.5, D: 1.5 };

export const DEFAULT_GOAL_WEIGHT = 60;
export const MAX_GOALS = 10;
export const MAX_COMPETENCIES = 15;
