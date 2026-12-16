import { fbcFromClickId, hashed, normalizeEmail, normalizePhone, sha256 } from "./hash";

export type MetaActionSource = "website" | "chat" | "system_generated";

export interface MetaVisitor {
  ip: string | null;
  userAgent: string | null;
  fbp: string | null;
  fbc: string | null;
  fbclid?: string | null;
}

export interface MetaEventInput {
  name: string;
  eventId: string;
  time: Date;
  source: MetaActionSource;
  url?: string | null;
  visitor?: MetaVisitor | null;
  email?: string | null;
  phone?: string | null;
  externalId?: string | null;
  leadId?: string | null;
  metaLeadId?: string | null;
  customData?: Record<string, unknown>;
}

export interface MetaEvent {
  event_name: string;
  event_time: number;
  event_id: string;
  action_source: MetaActionSource;
  event_source_url?: string;
  user_data: Record<string, unknown>;
  custom_data?: Record<string, unknown>;
}

function metaLeadIdValue(id: string): number | string {
  const value = Number(id);
  return Number.isSafeInteger(value) ? value : id;
}

export function buildMetaEvent(input: MetaEventInput): MetaEvent {
  const visitor = input.visitor;
  const fbc = visitor?.fbc ?? fbcFromClickId(visitor?.fbclid, input.time);
  const userData: Record<string, unknown> = {
    em: hashed(normalizeEmail(input.email)),
    ph: hashed(normalizePhone(input.phone)),
    external_id: input.externalId ? [sha256(input.externalId)] : undefined,
    client_ip_address: visitor?.ip ?? undefined,
    client_user_agent: visitor?.userAgent ?? undefined,
    fbp: visitor?.fbp ?? undefined,
    fbc: fbc ?? undefined,
    lead_id: input.metaLeadId ? metaLeadIdValue(input.metaLeadId) : undefined,
  };
  const event: MetaEvent = {
    event_name: input.name,
    event_time: Math.floor(input.time.getTime() / 1000),
    event_id: input.eventId,
    action_source: input.source,
    user_data: Object.fromEntries(
      Object.entries(userData).filter(([, value]) => value !== undefined),
    ),
  };
  if (input.url) event.event_source_url = input.url;
  if (input.customData && Object.keys(input.customData).length > 0) {
    event.custom_data = input.customData;
  }
  return event;
}
