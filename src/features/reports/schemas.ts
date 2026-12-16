import { z } from "zod";
import { LEAD_SOURCES, LEAD_STAGES } from "@/config/crm";
import { DEAL_STATUSES, PAYMENT_METHODS } from "@/config/sales";

export const CRM_REPORT_ROLES = [
  "owner",
  "admin",
  "direktur",
  "general_manager",
  "marketing_manager",
  "marketing_supervisor",
] as const;
export const SALES_REPORT_ROLES = [...CRM_REPORT_ROLES, "finance", "finance_manager"] as const;
export const SPEND_EDIT_ROLES = ["owner", "marketing_manager"] as const;

const amount = z.preprocess(
  (value) => {
    if (typeof value === "number") return Number.isNaN(value) ? undefined : value;
    if (typeof value === "string") {
      const digits = value.replace(/\D/g, "");
      return digits === "" ? undefined : Number(digits);
    }
    return value;
  },
  z
    .number({ error: "Isi jumlah biaya." })
    .int("Isi jumlah biaya tanpa sen.")
    .min(1000, "Biaya minimal Rp 1.000.")
    .max(100_000_000_000, "Biaya maksimal Rp 100 miliar."),
);

export const spendSchema = z.object({
  id: z.uuid().optional(),
  month: z.string({ error: "Pilih bulan." }).regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pilih bulan."),
  projectId: z.uuid().nullable(),
  source: z.enum(LEAD_SOURCES).nullable(),
  amount,
  note: z
    .string()
    .trim()
    .max(300, "Catatan maksimal 300 huruf.")
    .nullish()
    .transform((value) => value || null),
});
export type SpendInput = z.input<typeof spendSchema>;
export type SpendValues = z.output<typeof spendSchema>;

export const spendIdSchema = z.object({ spendId: z.uuid() });

const count = z.coerce.number();
const minutes = z.number().nullable();

export const crmReportSchema = z.object({
  slaMinutes: z.number(),
  totals: z.object({
    leads: count,
    closings: count,
    revenue: count,
    spend: count,
    generalSpend: count,
    commission: count,
  }),
  funnel: z.array(z.object({ stage: z.enum(LEAD_STAGES), count })),
  lost: z.array(z.object({ reason: z.string(), count })),
  sources: z.array(
    z.object({
      source: z.enum(LEAD_SOURCES),
      leads: count,
      surveyed: count,
      closings: count,
      spend: count,
      commission: count,
    }),
  ),
  response: z.object({
    responded: count,
    waiting: count,
    unassigned: count,
    withinSla: count,
    medianMinutes: minutes,
    averageMinutes: minutes,
  }),
  marketing: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      leads: count,
      responded: count,
      medianMinutes: minutes,
      closings: count,
    }),
  ),
  projects: z.array(
    z.object({
      projectId: z.string(),
      name: z.string(),
      sold: count,
      available: count,
      averageDays: z.number().nullable(),
    }),
  ),
});
export type CrmReport = z.output<typeof crmReportSchema>;

export const salesReportRowSchema = z.object({
  deal_id: z.string(),
  code: z.string(),
  closed_at: z.string(),
  project_name: z.string(),
  unit_code: z.string(),
  buyer_name: z.string(),
  marketing_name: z.string().nullable(),
  payment_method: z.enum(PAYMENT_METHODS),
  status: z.enum(DEAL_STATUSES),
  list_price: count,
  discount: count,
  final_price: count,
  paid: count,
});

export const crmReportExportSchema = z.object({
  period: z.string().max(20).optional(),
  projectId: z.uuid().nullable(),
  format: z.enum(["xlsx", "pdf"]),
});
