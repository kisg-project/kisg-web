import {
  LEAD_LOST_REASON_LABEL,
  type LeadLostReason,
  type LeadStage,
  type LeadTemperature,
} from "@/config/crm";
import { toWhatsAppNumber } from "@/lib/format";
import type { LeadSummary, WaTemplate } from "./types";

export type LeadView = "saya" | "antrean" | "semua";

export type SlaState =
  | { kind: "selesai" }
  | { kind: "tanpa" }
  | { kind: "berjalan"; minutesLeft: number; dueAt: string }
  | { kind: "lewat"; dueAt: string };

export function slaState(
  lead: Pick<LeadSummary, "slaDueAt" | "firstResponseAt" | "ownerId">,
  now: Date,
): SlaState {
  if (lead.firstResponseAt) return { kind: "selesai" };
  if (!lead.slaDueAt || !lead.ownerId) return { kind: "tanpa" };
  const left = Math.floor((new Date(lead.slaDueAt).getTime() - now.getTime()) / 60_000);
  if (left < 0) return { kind: "lewat", dueAt: lead.slaDueAt };
  return { kind: "berjalan", minutesLeft: left, dueAt: lead.slaDueAt };
}

export function leadsForView(
  leads: readonly LeadSummary[],
  view: LeadView,
  userId: string,
): LeadSummary[] {
  if (view === "saya") return leads.filter((lead) => lead.ownerId === userId);
  if (view === "antrean") return leads.filter((lead) => lead.ownerId === null);
  return [...leads];
}

export function matchesLead(lead: LeadSummary, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const digits = needle.replace(/\D/g, "");
  return (
    lead.fullName.toLowerCase().includes(needle) ||
    (lead.projectName ?? "").toLowerCase().includes(needle) ||
    lead.tags.some((tag) => tag.includes(needle)) ||
    (digits.length >= 3 && lead.phone.replace(/\D/g, "").includes(digits.replace(/^0/, "")))
  );
}

export function parseTags(value: string): string[] {
  const tags = value
    .split(",")
    .map((tag) => tag.trim().toLowerCase().replace(/\s+/g, " "))
    .filter(Boolean);
  return [...new Set(tags)];
}

export function matchesTemperature(
  lead: Pick<LeadSummary, "temperature">,
  filter: LeadTemperature | "semua" | "tanpa",
): boolean {
  if (filter === "semua") return true;
  if (filter === "tanpa") return lead.temperature === null;
  return lead.temperature === filter;
}

export function lostReasonText(code: LeadLostReason | null, detail: string | null): string | null {
  if (!code) return detail;
  const label = LEAD_LOST_REASON_LABEL[code];
  if (!detail) return label;
  return code === "lainnya" ? detail : `${label}, ${detail}`;
}

export interface TemplateValues {
  nama: string;
  proyek: string;
  marketing: string;
}

export function fillTemplate(body: string, values: TemplateValues): string {
  return body
    .replaceAll("{nama}", values.nama)
    .replaceAll("{proyek}", values.proyek)
    .replaceAll("{marketing}", values.marketing);
}

export function templatesForStage(
  templates: readonly WaTemplate[],
  stage: LeadStage,
): WaTemplate[] {
  return templates
    .filter((template) => template.stage === null || template.stage === stage)
    .sort(
      (a, b) =>
        Number(b.stage === stage) - Number(a.stage === stage) ||
        a.sortOrder - b.sortOrder ||
        a.title.localeCompare(b.title),
    );
}

export function whatsAppLink(phone: string, text?: string): string {
  const base = `https://wa.me/${toWhatsAppNumber(phone)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
