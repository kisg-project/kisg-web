import { z } from "zod";
import { normalizePhoneID } from "@/lib/format";

export const AGENT_KINDS = ["perorangan", "kantor"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

export const AGENT_KIND_LABEL: Record<AgentKind, string> = {
  perorangan: "Perorangan",
  kantor: "Kantor agen",
};

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => value || null);

const optionalDigits = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value.replace(/[\s.-]/g, "") : null))
    .refine((value) => value === null || pattern.test(value), message);

const optionalDate = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null)
  .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), "Tanggal tidak valid.");

export const phoneField = z
  .string({ error: "Isi nomor HP." })
  .trim()
  .min(1, "Isi nomor HP.")
  .transform((value, context) => {
    const normalized = normalizePhoneID(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message: "Nomor HP tidak valid. Contoh: 0812 3456 7890.",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const agentSchema = z
  .object({
    id: z.uuid().optional(),
    kind: z.enum(AGENT_KINDS, "Pilih jenis agen."),
    name: z
      .string({ error: "Isi nama agen." })
      .trim()
      .min(2, "Isi nama agen, minimal 2 huruf.")
      .max(120, "Nama maksimal 120 karakter."),
    officeName: optionalText(160, "Nama kantor maksimal 160 karakter."),
    phone: phoneField,
    email: z
      .string({ error: "Isi email." })
      .trim()
      .toLowerCase()
      .min(1, "Isi email.")
      .pipe(z.email("Format email tidak valid. Contoh: nama@email.com.")),
    address: optionalText(300, "Alamat maksimal 300 karakter."),
    agreementNumber: optionalText(80, "Nomor perjanjian maksimal 80 karakter."),
    agreementStart: optionalDate,
    agreementEnd: optionalDate,
    note: optionalText(500, "Catatan maksimal 500 karakter."),
    nik: optionalDigits(/^\d{16}$/, "NIK harus 16 angka."),
    npwp: optionalDigits(/^\d{15,16}$/, "NPWP harus 15 atau 16 angka."),
    bankName: optionalText(80, "Nama bank maksimal 80 karakter."),
    accountNumber: optionalDigits(/^\d{5,20}$/, "Nomor rekening 5 sampai 20 angka."),
    accountName: optionalText(120, "Nama pemilik rekening maksimal 120 karakter."),
  })
  .refine((value) => value.kind === "perorangan" || Boolean(value.officeName), {
    path: ["officeName"],
    message: "Isi nama kantor agen.",
  })
  .refine(
    (value) =>
      !value.agreementStart || !value.agreementEnd || value.agreementEnd >= value.agreementStart,
    { path: ["agreementEnd"], message: "Tanggal berakhir tidak boleh sebelum tanggal mulai." },
  )
  .refine((value) => !value.accountNumber || Boolean(value.bankName && value.accountName), {
    path: ["bankName"],
    message: "Lengkapi nama bank dan nama pemilik rekening.",
  });
export type AgentInput = z.input<typeof agentSchema>;
export type AgentValues = z.output<typeof agentSchema>;

export const agentSettingsSchema = z.object({
  enabled: z.boolean(),
  claimDays: z.coerce
    .number({ error: "Isi masa klaim." })
    .int("Masa klaim dalam hari, tanpa koma.")
    .min(1, "Masa klaim minimal 1 hari.")
    .max(180, "Masa klaim maksimal 180 hari."),
});
export type AgentSettingsInput = z.input<typeof agentSettingsSchema>;

export const agentIdSchema = z.object({ agentId: z.uuid() });

export const agentActiveSchema = z.object({ agentId: z.uuid(), active: z.boolean() });

export const agentActivationSchema = z
  .object({
    phone: phoneField,
    password: z
      .string({ error: "Isi password." })
      .min(10, "Password minimal 10 karakter.")
      .max(128, "Password maksimal 128 karakter.")
      .regex(/[a-z]/, "Password harus memuat huruf kecil.")
      .regex(/[A-Z]/, "Password harus memuat huruf besar.")
      .regex(/[0-9]/, "Password harus memuat angka."),
    confirm: z.string({ error: "Ulangi password." }),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "Konfirmasi password tidak sama.",
  });
export type AgentActivationInput = z.input<typeof agentActivationSchema>;

export const AGREEMENT_MAX_BYTES = 5 * 1024 * 1024;

export const registerClaimSchema = z.object({
  fullName: z
    .string({ error: "Isi nama konsumen." })
    .trim()
    .min(2, "Isi nama konsumen, minimal 2 huruf.")
    .max(80, "Nama maksimal 80 karakter."),
  phone: phoneField,
  projectId: z.uuid().nullable(),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
  consent: z.boolean().refine((value) => value, "Centang persetujuan konsumen dulu."),
});
export type RegisterClaimInput = z.input<typeof registerClaimSchema>;
export type RegisterClaimValues = z.output<typeof registerClaimSchema>;

export const extendClaimSchema = z.object({
  claimId: z.uuid(),
  days: z.coerce
    .number({ error: "Isi jumlah hari." })
    .int("Jumlah hari tanpa koma.")
    .min(1, "Perpanjangan minimal 1 hari.")
    .max(90, "Perpanjangan maksimal 90 hari."),
});
export type ExtendClaimInput = z.input<typeof extendClaimSchema>;

export const cancelClaimSchema = z.object({
  claimId: z.uuid(),
  reason: z
    .string({ error: "Tulis alasan pembatalan." })
    .trim()
    .min(5, "Tulis alasan pembatalan, minimal 5 huruf.")
    .max(300, "Alasan maksimal 300 karakter."),
});
export type CancelClaimInput = z.input<typeof cancelClaimSchema>;

export const CLAIM_STATUSES = ["aktif", "closing", "kedaluwarsa", "dibatalkan"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_STATUS_META: Record<ClaimStatus, { label: string; tone: string }> = {
  aktif: { label: "Terlindungi", tone: "bg-success-100 text-success-800" },
  closing: { label: "Closing", tone: "bg-info-100 text-info-800" },
  kedaluwarsa: { label: "Kedaluwarsa", tone: "bg-neutral-100 text-neutral-700" },
  dibatalkan: { label: "Dibatalkan", tone: "bg-danger-100 text-danger-700" },
};

export const AGENT_CLAIM_VIEW_ROLES = ["owner", "marketing_manager", "finance"] as const;
export const AGENT_CLAIM_MANAGER_ROLES = ["owner", "marketing_manager"] as const;
