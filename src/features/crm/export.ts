import { z } from "zod";
import {
  LEAD_SOURCE_LABEL,
  LEAD_STAGE_LABEL,
  LEAD_STAGES,
  LEAD_TEMPERATURE_LABEL,
  LEAD_TEMPERATURES,
} from "@/config/crm";
import type { ExportReport } from "@/lib/export/format";
import { toJakartaDateString } from "@/lib/format";
import type { LeadSummary } from "./types";
import { leadsForView, matchesLead, matchesTemperature, type LeadView } from "./utils";

export const leadExportSchema = z.object({
  view: z.enum(["saya", "antrean", "semua"]),
  query: z.string().trim().max(100),
  stage: z.union([z.enum(LEAD_STAGES), z.literal("semua")]),
  temperature: z.union([z.enum(LEAD_TEMPERATURES), z.literal("semua"), z.literal("tanpa")]),
});
export type LeadExportFilter = z.output<typeof leadExportSchema>;

export const leadExportRequestSchema = leadExportSchema.extend({ format: z.enum(["xlsx", "pdf"]) });

const VIEW_LABEL: Record<LeadView, string> = {
  saya: "Lead saya",
  antrean: "Antrean",
  semua: "Semua lead",
};

export function filterLeads(
  leads: readonly LeadSummary[],
  filter: LeadExportFilter,
  userId: string,
): LeadSummary[] {
  return leadsForView(leads, filter.view, userId).filter(
    (lead) =>
      (filter.stage === "semua" || lead.stage === filter.stage) &&
      matchesTemperature(lead, filter.temperature) &&
      matchesLead(lead, filter.query),
  );
}

function describe(filter: LeadExportFilter): string {
  const parts = [VIEW_LABEL[filter.view]];
  if (filter.stage !== "semua") parts.push(`tahap ${LEAD_STAGE_LABEL[filter.stage]}`);
  if (filter.temperature === "tanpa") parts.push("tanpa suhu");
  else if (filter.temperature !== "semua") {
    parts.push(`suhu ${LEAD_TEMPERATURE_LABEL[filter.temperature]}`);
  }
  if (filter.query) parts.push(`cari "${filter.query}"`);
  return parts.join(", ");
}

export function leadExport(input: {
  leads: readonly LeadSummary[];
  filter: LeadExportFilter;
  userId: string;
  generatedAt: string;
}): ExportReport {
  const rows = filterLeads(input.leads, input.filter, input.userId);
  const date = toJakartaDateString(input.generatedAt);
  return {
    fileName: `lead crm ${input.filter.view} ${date}`,
    title: "Daftar lead",
    period: `Data per ${date}, ${describe(input.filter)}`,
    generatedAt: input.generatedAt,
    sheets: [
      {
        name: "Lead",
        title: `${VIEW_LABEL[input.filter.view]} (${String(rows.length)} lead)`,
        columns: [
          { header: "Nama", kind: "text" },
          { header: "Nomor HP", kind: "text" },
          { header: "Proyek", kind: "text" },
          { header: "Sumber", kind: "text" },
          { header: "Tahap", kind: "center" },
          { header: "Suhu", kind: "center" },
          { header: "Marketing", kind: "text" },
          { header: "Masuk", kind: "datetime" },
          { header: "Respons pertama", kind: "datetime" },
          { header: "Aktivitas terakhir", kind: "datetime" },
          { header: "Tag", kind: "text" },
        ],
        rows: rows.map((lead) => [
          lead.fullName,
          lead.phone,
          lead.projectName,
          LEAD_SOURCE_LABEL[lead.source],
          LEAD_STAGE_LABEL[lead.stage],
          lead.temperature ? LEAD_TEMPERATURE_LABEL[lead.temperature] : null,
          lead.ownerName ?? (lead.ownerId ? null : "Antrean"),
          lead.createdAt,
          lead.firstResponseAt,
          lead.lastActivityAt,
          lead.tags.join(", ") || null,
        ]),
      },
    ],
  };
}
