import type { CycleStatus, Grade, ItemKind, ReviewStatus, Score } from "@/config/performance";

export interface PerformanceItem {
  id: string;
  reviewId: string;
  kind: ItemKind;
  title: string;
  description: string | null;
  weight: number | null;
  selfScore: Score | null;
  selfNote: string | null;
  managerScore: Score | null;
  managerNote: string | null;
}

export interface PerformanceReview {
  id: string;
  cycleId: string;
  cycleName: string;
  cycleStatus: CycleStatus;
  periodStart: string;
  periodEnd: string;
  selfDue: string;
  managerDue: string;
  goalWeight: number;
  userId: string;
  fullName: string;
  nip: string | null;
  positionTitle: string | null;
  appraiserId: string | null;
  appraiserName: string | null;
  status: ReviewStatus;
  goalsSetAt: string | null;
  selfSubmittedAt: string | null;
  managerSubmittedAt: string | null;
  finalizedAt: string | null;
  acknowledgedAt: string | null;
  selfComment: string | null;
  managerComment: string | null;
  hrNote: string | null;
  employeeComment: string | null;
  goalScore: number | null;
  competencyScore: number | null;
  finalScore: number | null;
  grade: Grade | null;
  isMine: boolean;
  canAppraise: boolean;
  items: PerformanceItem[];
}

export interface PerformanceCycle {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  selfDue: string;
  managerDue: string;
  goalWeight: number;
  status: CycleStatus;
}

export interface CompetencyEntry {
  name: string;
  description: string;
}

export interface CompetencyTemplate {
  positionId: string | null;
  positionTitle: string;
  items: CompetencyEntry[];
}
