import type {
  HolidayKind,
  LeaveAttachmentRule,
  LeaveDayBasis,
  LeaveGrantKind,
  LeaveHalf,
  LeaveStatus,
} from "@/config/leave";
import type { Gender } from "@/config/hr";

export interface LeaveType {
  id: string;
  name: string;
  description: string | null;
  usesBalance: boolean;
  paid: boolean;
  attachmentRule: LeaveAttachmentRule;
  dayBasis: LeaveDayBasis;
  maxDays: number | null;
  minNoticeDays: number;
  allowHalfDay: boolean;
  gender: Gender | null;
}

export interface LeaveRequest {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  nip: string | null;
  typeId: string;
  typeName: string;
  usesBalance: boolean;
  paid: boolean;
  startsOn: string;
  endsOn: string;
  half: LeaveHalf | null;
  days: number;
  reason: string;
  handover: string | null;
  attachmentPath: string | null;
  attachmentType: string | null;
  status: LeaveStatus;
  requestedBy: string;
  requesterName: string;
  decidedAt: string | null;
  decisionNote: string | null;
  cancelledAt: string | null;
  cancelNote: string | null;
  createdAt: string;
  signed: boolean;
  waitingFor: string | null;
}

export interface LeaveBalance {
  available: number;
  pending: number;
  annual: number;
  carried: number;
  adjusted: number;
  used: number;
  carryExpiresOn: string | null;
  nextGrantOn: string | null;
  eligibleOn: string | null;
}

export interface LeaveGrantRow {
  id: string;
  kind: LeaveGrantKind;
  year: number;
  days: number;
  left: number;
  startsOn: string;
  expiresOn: string;
  note: string | null;
}

export interface LeaveSettings {
  annualDays: number;
  eligibleAfterMonths: number;
  prorateFirstYear: boolean;
  carryOverMax: number;
  carryOverExpiresMonth: number;
}

export interface Holiday {
  date: string;
  name: string;
  kind: HolidayKind;
}

export interface LeaveEmployee {
  userId: string;
  fullName: string;
  nip: string;
  gender: Gender | null;
  available: number;
  pending: number;
  grants: LeaveGrantRow[];
}

export interface LeaveBoard {
  viewerId: string;
  today: string;
  canRequest: boolean;
  canManage: boolean;
  canEditRules: boolean;
  viewerGender: Gender | null;
  balance: LeaveBalance | null;
  requests: LeaveRequest[];
  types: LeaveType[];
  holidays: Holiday[];
  settings: LeaveSettings;
  employees: LeaveEmployee[];
}
