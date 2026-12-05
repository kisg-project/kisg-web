import { z } from "zod";
import { normalizePhoneID } from "@/lib/format";

export const REFERRAL_CODE = /^KIS[A-Z0-9]{5}$/;

export const referralSettingsSchema = z.object({
  enabled: z.boolean(),
  rewardAmount: z.coerce
    .number({ error: "Isi nominal hadiah." })
    .int("Nominal tanpa koma.")
    .min(0, "Nominal tidak boleh minus.")
    .max(100_000_000, "Nominal maksimal Rp100.000.000."),
  terms: z
    .string()
    .trim()
    .max(500, "Ketentuan maksimal 500 karakter.")
    .nullish()
    .transform((value) => value || null),
});
export type ReferralSettingsInput = z.input<typeof referralSettingsSchema>;
export type ReferralSettingsValues = z.output<typeof referralSettingsSchema>;

export const createCodeSchema = z.object({
  holderName: z
    .string({ error: "Isi nama pemilik kode." })
    .trim()
    .min(2, "Isi nama pemilik kode, minimal 2 huruf.")
    .max(80, "Nama maksimal 80 karakter."),
  holderPhone: z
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
    }),
});
export type CreateCodeInput = z.input<typeof createCodeSchema>;

export const codeActiveSchema = z.object({ codeId: z.uuid(), active: z.boolean() });

export const attachCodeSchema = z.object({
  leadId: z.uuid(),
  code: z
    .string({ error: "Isi kode referral." })
    .trim()
    .toUpperCase()
    .regex(REFERRAL_CODE, "Kode referral berbentuk KIS diikuti 5 huruf atau angka."),
});
export type AttachCodeInput = z.input<typeof attachCodeSchema>;

export const rewardIdSchema = z.object({ rewardId: z.uuid() });

export const payRewardSchema = z.object({
  rewardId: z.uuid(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  transferRef: z
    .string()
    .trim()
    .max(80, "Nomor referensi maksimal 80 karakter.")
    .nullish()
    .transform((value) => value || null),
  proofPath: z.string().min(1, "Unggah bukti transfer dulu."),
});

export const REWARD_STATUS_META = {
  menunggu: { label: "Menunggu akad", tone: "bg-neutral-100 text-neutral-700" },
  siap: { label: "Perlu persetujuan", tone: "bg-warning-100 text-warning-800" },
  disetujui: { label: "Siap ditransfer", tone: "bg-info-100 text-info-800" },
  dibayar: { label: "Sudah ditransfer", tone: "bg-success-100 text-success-800" },
  batal: { label: "Batal", tone: "bg-danger-100 text-danger-700" },
} as const;
export type RewardStatus = keyof typeof REWARD_STATUS_META;

export const REFERRAL_VIEW_ROLES = ["owner", "marketing_manager", "marketing", "finance"] as const;
export const REFERRAL_MANAGER_ROLES = ["owner", "marketing_manager"] as const;

export function referralLink(siteUrl: string, code: string): string {
  return new URL(`/?ref=${code}`, siteUrl).toString();
}

export function referralShareText(siteUrl: string, code: string, holder: string): string {
  return `Halo, saya ${holder}. Kalau tertarik rumah dari KIS Group, isi data lewat tautan ini supaya dibantu marketing: ${referralLink(siteUrl, code)}`;
}
