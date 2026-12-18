import type {
  TrainingAttendance,
  TrainingKind,
  TrainingRequestStatus,
  TrainingResult,
  TrainingStatus,
} from "@/config/trainings";

export interface TrainingParticipant {
  id: string;
  programId: string;
  userId: string;
  fullName: string;
  attendance: TrainingAttendance;
  result: TrainingResult | null;
  score: number | null;
  note: string | null;
  certificateDocumentId: string | null;
}

export interface TrainingProgram {
  id: string;
  title: string;
  kind: TrainingKind;
  organizer: string;
  location: string | null;
  startsOn: string;
  endsOn: string;
  costPerPerson: number;
  description: string | null;
  certificateTypeId: string | null;
  certificateTypeName: string | null;
  status: TrainingStatus;
  statusNote: string | null;
  requestId: string | null;
  participants: TrainingParticipant[];
}

export interface TrainingRequest {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  title: string;
  kind: TrainingKind;
  organizer: string;
  location: string | null;
  startsOn: string;
  endsOn: string;
  cost: number;
  reason: string;
  status: TrainingRequestStatus;
  decisionNote: string | null;
  programId: string | null;
  createdAt: string;
}

export interface TrainingCandidate {
  userId: string;
  fullName: string;
  nip: string;
  positionTitle: string | null;
}

export interface TrainingBoard {
  viewerId: string;
  canManage: boolean;
  programs: TrainingProgram[];
  requests: TrainingRequest[];
  candidates: TrainingCandidate[];
  certificateTypes: { id: string; name: string }[];
}
