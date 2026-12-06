import { z } from "zod";

export const SALES_COMMISSION_ROLES = ["marketing", "manajer"] as const;
export type SalesCommissionRole = (typeof SALES_COMMISSION_ROLES)[number];
export const SALES_COMMISSION_ROLE_LABEL: Record<SalesCommissionRole, string> = {
  marketing: "Marketing",
  manajer: "Ketua tim",
};

export const SALES_COMMISSION_STAGE_LABEL = {
  uang_muka: "Termin uang muka",
  akad: "Termin akad",
} as const;
export type SalesCommissionStage = keyof typeof SALES_COMMISSION_STAGE_LABEL;

export const SALES_COMMISSION_STATUS_META = {
  perlu_harga: { label: "Belum ada skema", tone: "bg-warning-100 text-warning-800" },
  berjalan: { label: "Berjalan", tone: "bg-info-100 text-info-800" },
  selesai: { label: "Lunas", tone: "bg-success-100 text-success-800" },
  batal: { label: "Batal", tone: "bg-danger-100 text-danger-700" },
} as const;
export type SalesCommissionStatus = keyof typeof SALES_COMMISSION_STATUS_META;

export const SALES_PAYOUT_STATUS_META = {
  menunggu: { label: "Menunggu pembayaran konsumen", tone: "bg-neutral-100 text-neutral-700" },
  siap: { label: "Perlu persetujuan", tone: "bg-warning-100 text-warning-800" },
  disetujui: { label: "Siap ditransfer", tone: "bg-info-100 text-info-800" },
  dibayar: { label: "Sudah ditransfer", tone: "bg-success-100 text-success-800" },
  batal: { label: "Batal", tone: "bg-danger-100 text-danger-700" },
} as const;
export type SalesPayoutStatus = keyof typeof SALES_PAYOUT_STATUS_META;

export const SALES_COMMISSION_VIEW_ROLES = [
  "owner",
  "direktur",
  "general_manager",
  "finance",
  "finance_manager",
  "marketing_manager",
  "marketing",
] as const;
export const SALES_COMMISSION_FINANCE_ROLES = ["owner", "finance", "finance_manager"] as const;

export const COMMISSION_PROOF_MAX_BYTES = 5 * 1024 * 1024;

const optionalNumber = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? undefined
      : typeof value === "string"
        ? Number(value.replace(/\./g, "").replace(",", "."))
        : value,
  z.number().optional(),
);

const wholePercent = (required: string, range: string, min: number) =>
  z.coerce.number({ error: required }).int(range).min(min, range).max(100, range);

export const salesSchemeSchema = z
  .object({
    id: z.uuid().optional(),
    role: z.enum(SALES_COMMISSION_ROLES, "Pilih penerima komisi."),
    projectId: z.uuid().nullable(),
    unitTypeId: z.uuid().nullable(),
    basis: z.enum(["persen", "nominal"], "Pilih dasar komisi."),
    rate: optionalNumber,
    amount: optionalNumber,
    firstShare: wholePercent(
      "Isi porsi termin uang muka.",
      "Porsi termin uang muka 0 sampai 100%.",
      0,
    ),
    firstTriggerPercent: wholePercent(
      "Isi batas pembayaran konsumen.",
      "Batas pembayaran konsumen 1 sampai 100%.",
      1,
    ),
    note: z
      .string()
      .trim()
      .max(300, "Catatan maksimal 300 huruf.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.unitTypeId === null || value.projectId !== null, {
    path: ["unitTypeId"],
    message: "Pilih proyek dulu sebelum tipe.",
  })
  .refine(
    (value) =>
      value.basis !== "persen" ||
      (value.rate !== undefined && value.rate >= 0.01 && value.rate <= 20),
    { path: ["rate"], message: "Isi persen komisi, 0,01 sampai 20." },
  )
  .refine(
    (value) =>
      value.basis !== "nominal" ||
      (value.amount !== undefined &&
        Number.isInteger(value.amount) &&
        value.amount >= 100_000 &&
        value.amount <= 1_000_000_000),
    { path: ["amount"], message: "Isi nominal komisi, Rp 100.000 sampai Rp 1.000.000.000." },
  );
export type SalesSchemeInput = z.input<typeof salesSchemeSchema>;
export type SalesSchemeValues = z.output<typeof salesSchemeSchema>;

export const salesSchemeActiveSchema = z.object({ schemeId: z.uuid(), active: z.boolean() });
export const salesCommissionIdSchema = z.object({ commissionId: z.uuid() });
export const salesPayoutIdSchema = z.object({ payoutId: z.uuid() });

export const salesPayPayoutSchema = z.object({
  payoutId: z.uuid(),
  paidOn: z
    .string({ error: "Isi tanggal transfer." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  transferRef: z
    .string()
    .trim()
    .max(80, "Nomor referensi maksimal 80 huruf.")
    .nullish()
    .transform((value) => value || null),
  proofPath: z
    .string({ error: "Unggah bukti transfer dulu." })
    .min(1, "Unggah bukti transfer dulu."),
});

export function salesSchemeTitle(scheme: {
  role: SalesCommissionRole;
  projectName: string | null;
  unitTypeName: string | null;
}): string {
  return `${SALES_COMMISSION_ROLE_LABEL[scheme.role]}, ${scheme.projectName ?? "semua proyek"}${scheme.unitTypeName ? `, tipe ${scheme.unitTypeName}` : ""}`;
}
