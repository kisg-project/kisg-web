import type { WarningLevel, WarningStatus } from "@/config/warnings";

export interface WarningStamp {
  signerName: string;
  signerRole: string;
  signedAt: string;
  verifyCode: string;
}

export interface WarningEvidence {
  id: string;
  mime: string;
  size: number;
}

export interface WarningLetter {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  nip: string | null;
  position: string | null;
  level: WarningLevel;
  suggestedLevel: WarningLevel;
  violation: string;
  chronology: string;
  incidentOn: string;
  validMonths: number;
  issuedOn: string | null;
  validUntil: string | null;
  status: WarningStatus;
  createdBy: string | null;
  createdByName: string | null;
  submittedByName: string | null;
  decisionNote: string | null;
  cancelNote: string | null;
  revokeNote: string | null;
  revokedAt: string | null;
  acknowledgedAt: string | null;
  employeeResponse: string | null;
  refusedAt: string | null;
  refusedNote: string | null;
  companyStamp: WarningStamp | null;
  employeeStamp: WarningStamp | null;
  evidence: WarningEvidence[];
}

export interface WarningCandidate {
  userId: string;
  name: string;
  nip: string;
  position: string | null;
  activeLevel: WarningLevel | null;
  activeUntil: string | null;
  nextLevel: WarningLevel;
  hasOpen: boolean;
}

export interface WarningBoard {
  isHr: boolean;
  viewerId: string;
  letters: WarningLetter[];
  candidates: WarningCandidate[];
}

export interface UploadedEvidence {
  path: string;
  mime: string;
  size: number;
  name: string;
}
