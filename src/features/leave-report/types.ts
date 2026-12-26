import type { LeaveHalf } from "@/config/leave";
import type { OvertimeDayKind } from "@/config/overtime";

export interface ReportPerson {
  userId: string;
  fullName: string;
  nip: string | null;
}

export interface ReportLeave extends ReportPerson {
  id: string;
  number: string;
  typeName: string;
  usesBalance: boolean;
  paid: boolean;
  startsOn: string;
  endsOn: string;
  half: LeaveHalf | null;
  days: number;
  periodDays: number;
}

export interface ReportOvertime extends ReportPerson {
  id: string;
  number: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
  dayKind: OvertimeDayKind;
  minutes: number;
  actualMinutes: number | null;
  paidMinutes: number;
  weightedHours: number;
  amount: number | null;
}

export interface ReportRecap extends ReportPerson {
  leaveDays: number;
  permitDays: number;
  unpaidDays: number;
  overtimeCount: number;
  paidMinutes: number;
  weightedHours: number;
  amount: number | null;
}

export interface LeaveReport {
  month: string;
  from: string;
  to: string;
  label: string;
  seesWages: boolean;
  leaves: ReportLeave[];
  overtime: ReportOvertime[];
}
