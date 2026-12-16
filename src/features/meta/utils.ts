import { LEAD_STAGE_LABEL } from "@/config/crm";
import {
  META_BROWSER_EVENT_LABEL,
  META_EVENT_STATUSES,
  META_LEADGEN_STATUSES,
  type MetaEventStatus,
  type MetaLeadgenStatus,
} from "@/config/meta";

export function metaEventLabel(name: string): string {
  const stage = (LEAD_STAGE_LABEL as Record<string, string | undefined>)[name];
  if (stage) return `Tahap CRM: ${stage}`;
  return META_BROWSER_EVENT_LABEL[name] ?? name;
}

export function metaEventStatus(value: string): MetaEventStatus {
  return (META_EVENT_STATUSES as readonly string[]).includes(value)
    ? (value as MetaEventStatus)
    : "menunggu";
}

export function metaLeadgenStatus(value: string): MetaLeadgenStatus {
  return (META_LEADGEN_STATUSES as readonly string[]).includes(value)
    ? (value as MetaLeadgenStatus)
    : "menunggu";
}
