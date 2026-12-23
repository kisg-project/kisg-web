import type { LetterStatus, LetterSubject } from "@/config/letters";

export interface LetterType {
  id: string;
  name: string;
  body: string;
  subject: LetterSubject;
  needsAssignment: boolean;
  selfService: boolean;
}

export interface LetterStamp {
  signerName: string;
  signerRole: string;
  signedAt: string;
  verifyCode: string;
}

export interface Letter {
  id: string;
  number: string;
  typeId: string;
  typeName: string;
  userId: string;
  fullName: string;
  nip: string | null;
  purpose: string;
  destination: string | null;
  taskStartsOn: string | null;
  taskEndsOn: string | null;
  body: string | null;
  status: LetterStatus;
  requestedBy: string;
  requesterName: string;
  reviewNote: string | null;
  decisionNote: string | null;
  issuedOn: string | null;
  createdAt: string;
  stamp: LetterStamp | null;
}

export interface LetterCandidate {
  userId: string;
  fullName: string;
  nip: string;
  isActive: boolean;
}

export interface LetterBoard {
  viewerId: string;
  canManage: boolean;
  canEditTemplates: boolean;
  letters: Letter[];
  types: LetterType[];
  candidates: LetterCandidate[];
}
