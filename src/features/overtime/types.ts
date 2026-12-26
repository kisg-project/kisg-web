import type { OvertimeDayKind, OvertimeRound, OvertimeStatus } from "@/config/overtime";

export interface OvertimeRequest {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  nip: string | null;
  workDate: string;
  startsAt: string;
  endsAt: string;
  minutes: number;
  dayKind: OvertimeDayKind;
  sixDayWeek: boolean;
  reason: string;
  status: OvertimeStatus;
  requestedBy: string;
  requesterName: string;
  decidedAt: string | null;
  decisionNote: string | null;
  cancelledAt: string | null;
  cancelNote: string | null;
  createdAt: string;
  signed: boolean;
  waitingFor: string | null;
  actualMinutes: number | null;
  paidMinutes: number | null;
  weightedHours: number | null;
  hourlyWage: number | null;
  amount: number | null;
}

export interface OvertimeSettings {
  workdayMaxMinutes: number;
  weeklyMaxMinutes: number;
  restDayMaxMinutes: number;
  roundMinutes: OvertimeRound;
  requestBefore: boolean;
}

export interface OvertimeEmployee {
  userId: string;
  fullName: string;
  nip: string;
}

export interface OvertimeBoard {
  viewerId: string;
  today: string;
  now: number;
  canRequest: boolean;
  canManage: boolean;
  canEditRules: boolean;
  seesWages: boolean;
  team: OvertimeEmployee[];
  requests: OvertimeRequest[];
  settings: OvertimeSettings;
}
