import type { AppointmentKind, AppointmentStatus } from "@/config/crm";
import type {
  DistributionStatus,
  LeadActivityType,
  LeadAssignmentReason,
  LeadLostReason,
  LeadSource,
  LeadStage,
  LeadTemperature,
} from "@/config/crm";

export interface LeadSummary {
  id: string;
  fullName: string;
  phone: string;
  projectName: string | null;
  source: LeadSource;
  stage: LeadStage;
  temperature: LeadTemperature | null;
  tags: string[];
  ownerId: string | null;
  ownerName: string | null;
  slaDueAt: string | null;
  firstResponseAt: string | null;
  createdAt: string;
  lastActivityAt: string;
}

export interface LeadTimelineItem {
  id: string;
  at: string;
  actorName: string | null;
  kind: "aktivitas" | "pembagian";
  activityType?: LeadActivityType;
  reason?: LeadAssignmentReason;
  toName?: string | null;
  body: string | null;
}

export interface LeadDetail extends LeadSummary {
  email: string | null;
  sourceDetail: string | null;
  note: string | null;
  lostReason: string | null;
  lostReasonCode: LeadLostReason | null;
  timeline: LeadTimelineItem[];
  appointments: LeadAppointment[];
  tasks: LeadTask[];
}

export interface LeadAppointment {
  id: string;
  leadId: string;
  kind: AppointmentKind;
  startsAt: string;
  location: string | null;
  note: string | null;
  status: AppointmentStatus;
  outcome: string | null;
}

export interface LeadTask {
  id: string;
  leadId: string;
  title: string;
  dueAt: string;
  doneAt: string | null;
}

export interface AgendaItem {
  id: string;
  leadId: string;
  leadName: string;
  kind: "jadwal" | "tugas";
  title: string;
  at: string;
  location: string | null;
  overdue: boolean;
}

export interface MarketingChoice {
  id: string;
  name: string;
}

export interface DistributionRow {
  id: string;
  name: string;
  acceptsLeads: boolean;
  weight: number;
  dailyQuota: number | null;
  todayCount: number;
  status: DistributionStatus;
  awayUntil: string | null;
}

export interface WaTemplate {
  id: string;
  stage: LeadStage | null;
  title: string;
  body: string;
  sortOrder: number;
}
