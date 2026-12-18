import type { ChangeKind, ChangeStatus } from "@/config/employment-changes";

export interface ChangeStamp {
  signerName: string;
  signerRole: string;
  signedAt: string;
  verifyCode: string;
}

export interface EmploymentChange {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  nip: string | null;
  kind: ChangeKind;
  status: ChangeStatus;
  effectiveOn: string;
  reason: string;
  note: string | null;
  changePosition: boolean;
  changeLocation: boolean;
  changeManager: boolean;
  changeSalary: boolean;
  fromPosition: string | null;
  toPosition: string | null;
  fromLocation: string | null;
  toLocation: string | null;
  fromManager: string | null;
  toManager: string | null;
  fromBaseSalary: number | null;
  fromAllowance: number | null;
  toBaseSalary: number | null;
  toAllowance: number | null;
  toPositionId: string | null;
  toLocationId: string | null;
  toManagerId: string | null;
  submittedByName: string | null;
  decisionNote: string | null;
  cancelNote: string | null;
  companyStamp: ChangeStamp | null;
}
