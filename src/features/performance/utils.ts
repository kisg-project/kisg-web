import { GRADE_FLOOR, REVIEW_STATUS_LABEL, type Grade, type ItemKind } from "@/config/performance";
import { formatDateWIB } from "@/lib/format";
import type { PerformanceItem, PerformanceReview } from "./types";

export type ReviewAction = "susun_sasaran" | "nilai_diri" | "nilai_atasan" | "tinjau" | "setujui";

interface ScoredItem {
  kind: ItemKind;
  weight: number | null;
  score: number | null;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function gradeOf(score: number | null): Grade | null {
  if (score === null) return null;
  const value = round2(score);
  if (value >= GRADE_FLOOR.A) return "A";
  if (value >= GRADE_FLOOR.B) return "B";
  if (value >= GRADE_FLOOR.C) return "C";
  if (value >= GRADE_FLOOR.D) return "D";
  return "E";
}

export function goalScoreOf(items: readonly ScoredItem[]): number | null {
  const goals = items.filter((item) => item.kind === "sasaran");
  if (goals.length === 0 || goals.some((item) => item.score === null)) return null;
  return goals.reduce((sum, item) => sum + (item.weight ?? 0) * (item.score ?? 0), 0) / 100;
}

export function competencyScoreOf(items: readonly ScoredItem[]): number | null {
  const list = items.filter((item) => item.kind === "kompetensi");
  if (list.length === 0 || list.some((item) => item.score === null)) return null;
  return list.reduce((sum, item) => sum + (item.score ?? 0), 0) / list.length;
}

export function finalScoreOf(
  goal: number | null,
  competency: number | null,
  goalWeight: number,
): number | null {
  if (goal === null) return competency;
  if (competency === null) return goal;
  return (goal * goalWeight + competency * (100 - goalWeight)) / 100;
}

export function previewScore(
  items: readonly Pick<PerformanceItem, "id" | "kind" | "weight">[],
  scores: Readonly<Record<string, number | undefined>>,
  goalWeight: number,
): { goal: number | null; competency: number | null; final: number | null; grade: Grade | null } {
  const scored = items.map((item) => ({
    kind: item.kind,
    weight: item.weight,
    score: scores[item.id] ?? null,
  }));
  const goal = goalScoreOf(scored);
  const competency = competencyScoreOf(scored);
  const hasGoals = items.some((item) => item.kind === "sasaran");
  const hasCompetencies = items.some((item) => item.kind === "kompetensi");
  const complete = (!hasGoals || goal !== null) && (!hasCompetencies || competency !== null);
  const final = complete ? finalScoreOf(goal, competency, goalWeight) : null;
  return {
    goal: goal === null ? null : round2(goal),
    competency: competency === null ? null : round2(competency),
    final: final === null ? null : round2(final),
    grade: final === null ? null : gradeOf(final),
  };
}

export function weightTotal(goals: readonly { weight: number }[]): number {
  return goals.reduce((sum, goal) => sum + (Number.isFinite(goal.weight) ? goal.weight : 0), 0);
}

export function actionFor(review: PerformanceReview, isHr: boolean): ReviewAction | null {
  if (review.cycleStatus !== "berjalan" && review.status !== "selesai") return null;
  if (review.status === "sasaran" && review.canAppraise) return "susun_sasaran";
  if (review.status === "penilaian_diri" && review.isMine) return "nilai_diri";
  if (review.status === "penilaian_atasan" && review.canAppraise) return "nilai_atasan";
  if (review.status === "peninjauan_hr" && isHr && !review.isMine) return "tinjau";
  if (review.status === "selesai" && review.isMine && !review.acknowledgedAt) return "setujui";
  return null;
}

export function waitingOn(review: PerformanceReview): string {
  const appraiser = review.appraiserName ?? "HR";
  switch (review.status) {
    case "sasaran":
      return `Menunggu sasaran dari ${appraiser}`;
    case "penilaian_diri":
      return `Menunggu penilaian diri, tenggat ${formatDateWIB(review.selfDue)}`;
    case "penilaian_atasan":
      return `Menunggu nilai dari ${appraiser}, tenggat ${formatDateWIB(review.managerDue)}`;
    case "peninjauan_hr":
      return "Menunggu peninjauan HR";
    case "selesai":
      return review.acknowledgedAt
        ? "Hasil sudah disetujui karyawan"
        : "Menunggu persetujuan karyawan";
  }
}

export function reviewMeta(review: PerformanceReview): string {
  return [
    review.positionTitle ?? "Tanpa jabatan",
    review.cycleName,
    REVIEW_STATUS_LABEL[review.status],
  ]
    .filter(Boolean)
    .join(", ");
}

export function semesterOf(today: string): {
  name: string;
  periodStart: string;
  periodEnd: string;
  selfDue: string;
  managerDue: string;
} {
  const year = Number(today.slice(0, 4));
  const first = Number(today.slice(5, 7)) <= 6;
  const periodEnd = first ? `${String(year)}-06-30` : `${String(year)}-12-31`;
  const dueBase = new Date(`${periodEnd}T00:00:00Z`);
  const shift = (days: number) => {
    const next = new Date(dueBase.getTime() + days * 86_400_000);
    const value = next.toISOString().slice(0, 10);
    return value < today ? today : value;
  };
  return {
    name: `Semester ${first ? "1" : "2"} ${String(year)}`,
    periodStart: first ? `${String(year)}-01-01` : `${String(year)}-07-01`,
    periodEnd,
    selfDue: shift(7),
    managerDue: shift(14),
  };
}

export function formatScore(value: number | null): string {
  if (value === null) return "-";
  return value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
