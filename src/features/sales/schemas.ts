import { z } from "zod";
import {
  CUSTOMER_DOCUMENT_KINDS,
  EMPLOYMENT_TYPES,
  KPR_STAGES,
  MARITAL_STATUSES,
  PAYMENT_METHODS,
} from "@/config/sales";
import { normalizePhoneID } from "@/lib/format";

export const bookUnitSchema = z.object({
  unitId: z.uuid(),
  leadId: z.uuid("Pilih lead pembeli."),
  method: z.enum(PAYMENT_METHODS, "Pilih cara bayar."),
  note: z
    .string()
    .trim()
    .max(500, "Catatan maksimal 500 karakter.")
    .nullish()
    .transform((value) => value || null),
});
export type BookUnitInput = z.input<typeof bookUnitSchema>;
export type BookUnitValues = z.output<typeof bookUnitSchema>;

export const bookingProofSchema = z.object({
  dealId: z.uuid(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  path: z.string().min(1, "Unggah bukti transfer dulu."),
});

export const verifyBookingSchema = z
  .object({
    dealId: z.uuid(),
    accept: z.boolean(),
    reason: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.accept || (value.reason?.length ?? 0) >= 5, {
    path: ["reason"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });
export type VerifyBookingInput = z.input<typeof verifyBookingSchema>;

export const cancelBookingSchema = z.object({
  dealId: z.uuid(),
  reason: z
    .string({ error: "Tulis alasan pembatalan." })
    .trim()
    .min(5, "Tulis alasan pembatalan, minimal 5 huruf.")
    .max(300, "Alasan maksimal 300 karakter."),
});
export type CancelBookingInput = z.input<typeof cancelBookingSchema>;

export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => value || null);

export const sprRequestSchema = z.object({
  dealId: z.uuid(),
  fullName: z
    .string({ error: "Isi nama sesuai KTP." })
    .trim()
    .min(2, "Isi nama sesuai KTP.")
    .max(120, "Nama maksimal 120 karakter."),
  nik: z
    .string({ error: "Isi NIK." })
    .trim()
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => /^\d{16}$/.test(value), "NIK harus 16 angka."),
  address: z
    .string({ error: "Isi alamat sesuai KTP." })
    .trim()
    .min(5, "Isi alamat sesuai KTP.")
    .max(300, "Alamat maksimal 300 karakter."),
  birthPlace: optional(80, "Tempat lahir maksimal 80 karakter."),
  birthDate: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null)
    .refine(
      (value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value),
      "Tanggal lahir tidak valid.",
    ),
  occupation: optional(80, "Pekerjaan maksimal 80 karakter."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .nullish()
    .transform((value) => value || null)
    .refine(
      (value) => value === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value),
      "Format email tidak valid.",
    ),
});
export type SprRequestInput = z.input<typeof sprRequestSchema>;
export type SprRequestValues = z.output<typeof sprRequestSchema>;

export const sprSignedSchema = z.object({
  dealId: z.uuid(),
  path: z.string().min(1, "Unggah PDF SPR bertanda tangan dulu."),
  meteraiSerial: z
    .string({ error: "Isi nomor seri e-Meterai." })
    .trim()
    .min(5, "Isi nomor seri e-Meterai.")
    .max(60, "Nomor seri maksimal 60 karakter."),
});

export const sprTermsSchema = z.object({
  terms: z
    .string({ error: "Isi syarat SPR." })
    .trim()
    .min(20, "Syarat SPR minimal 20 karakter.")
    .max(6000, "Syarat SPR maksimal 6.000 karakter."),
});
export type SprTermsInput = z.input<typeof sprTermsSchema>;

export const SPR_STATUS_META = {
  draf: { label: "SPR belum dibuat", tone: "bg-neutral-100 text-neutral-700" },
  menunggu_persetujuan: {
    label: "SPR menunggu persetujuan",
    tone: "bg-warning-100 text-warning-800",
  },
  ditolak: { label: "SPR ditolak", tone: "bg-danger-100 text-danger-700" },
  disetujui: { label: "SPR disetujui", tone: "bg-info-100 text-info-800" },
  ditandatangani: { label: "SPR bermeterai", tone: "bg-success-100 text-success-800" },
} as const;
export type SprStatus = keyof typeof SPR_STATUS_META;

export const scheduleSchema = z.object({
  dealId: z.uuid(),
  downPayment: z.coerce
    .number({ error: "Isi uang muka." })
    .int("Uang muka tanpa koma.")
    .min(0, "Uang muka tidak boleh minus."),
  months: z.coerce
    .number({ error: "Isi jumlah bulan." })
    .int("Jumlah bulan tanpa koma.")
    .min(1, "Minimal 1 bulan.")
    .max(120, "Maksimal 120 bulan."),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal jatuh tempo pertama."),
});
export type ScheduleInput = z.input<typeof scheduleSchema>;
export type ScheduleValues = z.output<typeof scheduleSchema>;

export const customerPaymentSchema = z.object({
  scheduleId: z.uuid(),
  amount: z.coerce.number().int().positive("Isi nominal pembayaran."),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal transfer."),
  path: z.string().min(1, "Unggah bukti transfer dulu."),
});

export const verifyPaymentSchema = z
  .object({
    paymentId: z.uuid(),
    accept: z.boolean(),
    reason: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.accept || (value.reason?.length ?? 0) >= 5, {
    path: ["reason"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });

export const paymentRulesSchema = z.object({
  dpMinPercent: z.coerce
    .number({ error: "Isi DP minimal." })
    .min(0, "Minimal 0%.")
    .max(100, "Maksimal 100%."),
  cashKerasDays: z.coerce
    .number({ error: "Isi batas pelunasan." })
    .int()
    .min(1, "Minimal 1 hari.")
    .max(365, "Maksimal 365 hari."),
  maxCashBertahapMonths: z.coerce
    .number({ error: "Isi tenor cash bertahap." })
    .int()
    .min(1, "Minimal 1 bulan.")
    .max(60, "Maksimal 60 bulan."),
  maxInhouseMonths: z.coerce
    .number({ error: "Isi tenor inhouse." })
    .int()
    .min(1, "Minimal 1 bulan.")
    .max(120, "Maksimal 120 bulan."),
  analysisMaxRatio: z.coerce
    .number({ error: "Isi batas rasio cicilan." })
    .min(1, "Minimal 1%.")
    .max(100, "Maksimal 100%."),
});
export type PaymentRulesInput = z.input<typeof paymentRulesSchema>;

export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_TYPES = ["application/pdf", "image/webp", "image/jpeg"] as const;

export const customerDocumentSchema = z
  .object({
    leadId: z.uuid(),
    kind: z.enum(CUSTOMER_DOCUMENT_KINDS, "Pilih jenis berkas."),
    path: z.string().min(1).max(300),
    mimeType: z.enum(DOCUMENT_TYPES),
    size: z.number().int().min(1).max(DOCUMENT_MAX_BYTES, "Ukuran berkas maksimal 5 MB."),
    note: z
      .string()
      .trim()
      .max(200, "Keterangan maksimal 200 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.kind !== "lainnya" || Boolean(value.note), {
    path: ["note"],
    message: "Tulis nama berkas untuk jenis lainnya.",
  });
export type CustomerDocumentInput = z.input<typeof customerDocumentSchema>;

export const reviewDocumentSchema = z
  .object({
    documentId: z.uuid(),
    valid: z.boolean(),
    note: z
      .string()
      .trim()
      .max(300, "Alasan maksimal 300 karakter.")
      .nullish()
      .transform((value) => value || null),
  })
  .refine((value) => value.valid || (value.note?.length ?? 0) >= 5, {
    path: ["note"],
    message: "Tulis alasan penolakan, minimal 5 huruf.",
  });

export const removeDocumentSchema = z.object({ documentId: z.uuid() });

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => value || null);

const rupiah = (message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" ? Number(value.replace(/\D/g, "")) : value),
    z.number(message).int(message).positive(message),
  );

export const kprBankSchema = z.object({
  id: z.uuid().nullish(),
  name: z
    .string()
    .trim()
    .min(2, "Isi nama bank, minimal 2 huruf.")
    .max(80, "Nama bank maksimal 80 huruf."),
  branch: optionalText(80, "Cabang maksimal 80 huruf."),
  contactName: optionalText(80, "Nama kontak maksimal 80 huruf."),
  contactPhone: z
    .string()
    .trim()
    .nullish()
    .transform((value, ctx) => {
      if (!value) return null;
      const phone = normalizePhoneID(value);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid." });
        return z.NEVER;
      }
      return phone;
    }),
  isActive: z.boolean(),
});
export type KprBankInput = z.input<typeof kprBankSchema>;

export const kprCreateSchema = z.object({
  dealId: z.uuid(),
  bankId: z.uuid("Pilih bank."),
  amount: rupiah("Isi plafon pengajuan."),
  tenor: z.preprocess(
    (value) => (typeof value === "string" ? Number(value) : value),
    z
      .number("Isi tenor dalam bulan.")
      .int()
      .min(12, "Tenor minimal 12 bulan.")
      .max(360, "Tenor maksimal 360 bulan."),
  ),
  note: optionalText(300, "Catatan maksimal 300 huruf."),
});
export type KprCreateInput = z.input<typeof kprCreateSchema>;
export type KprCreateValues = z.output<typeof kprCreateSchema>;

export const kprAdvanceSchema = z
  .object({
    applicationId: z.uuid(),
    stage: z.enum(KPR_STAGES),
    note: optionalText(300, "Catatan maksimal 300 huruf."),
    approvedAmount: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value.trim()
            ? Number(value.replace(/\D/g, ""))
            : null
          : value,
      z.number().int().positive("Isi plafon yang disetujui bank.").nullish(),
    ),
    sp3kNumber: optionalText(60, "Nomor SP3K maksimal 60 huruf."),
    sp3kDate: z.iso
      .date()
      .nullish()
      .or(z.literal("").transform(() => null)),
    sp3kValidUntil: z.iso
      .date()
      .nullish()
      .or(z.literal("").transform(() => null)),
    akadDate: z.iso
      .date()
      .nullish()
      .or(z.literal("").transform(() => null)),
  })
  .superRefine((value, ctx) => {
    if ((value.stage === "ditolak" || value.stage === "batal") && (value.note?.length ?? 0) < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Tulis alasannya, minimal 5 huruf.",
      });
    }
    if (value.stage === "sp3k") {
      if (!value.approvedAmount)
        ctx.addIssue({
          code: "custom",
          path: ["approvedAmount"],
          message: "Isi plafon yang disetujui bank.",
        });
      if (!value.sp3kNumber)
        ctx.addIssue({ code: "custom", path: ["sp3kNumber"], message: "Isi nomor SP3K." });
      if (!value.sp3kDate)
        ctx.addIssue({ code: "custom", path: ["sp3kDate"], message: "Isi tanggal SP3K." });
    }
    if (value.stage === "akad_kredit" && !value.akadDate) {
      ctx.addIssue({ code: "custom", path: ["akadDate"], message: "Isi tanggal akad kredit." });
    }
  });
export type KprAdvanceInput = z.input<typeof kprAdvanceSchema>;

export const kprDisburseSchema = z.object({
  applicationId: z.uuid(),
  kind: z.enum(["termin", "retensi"]),
  label: z
    .string()
    .trim()
    .min(2, "Isi keterangan pencairan.")
    .max(80, "Keterangan maksimal 80 huruf."),
  amount: rupiah("Isi nominal pencairan."),
  date: z.iso.date("Isi tanggal pencairan."),
});
export type KprDisburseInput = z.input<typeof kprDisburseSchema>;

export const ppjbRequestSchema = z.object({ dealId: z.uuid() });

export const ppjbSignedSchema = z.object({
  dealId: z.uuid(),
  path: z.string().min(1, "Unggah PDF PPJB bertanda tangan dulu."),
  meteraiSerial: z
    .string({ error: "Isi nomor seri e-Meterai." })
    .trim()
    .min(5, "Isi nomor seri e-Meterai.")
    .max(60, "Nomor seri maksimal 60 karakter."),
});

export const ppjbSettingsSchema = z.object({
  terms: z
    .string({ error: "Isi pasal PPJB." })
    .trim()
    .min(50, "Isi PPJB minimal 50 karakter.")
    .max(12000, "Isi PPJB maksimal 12.000 karakter."),
  signerName: z
    .string({ error: "Isi nama penandatangan." })
    .trim()
    .min(2, "Isi nama penandatangan.")
    .max(120, "Nama maksimal 120 karakter."),
  signerTitle: z
    .string({ error: "Isi jabatan penandatangan." })
    .trim()
    .min(2, "Isi jabatan penandatangan.")
    .max(80, "Jabatan maksimal 80 karakter."),
});
export type PpjbSettingsInput = z.input<typeof ppjbSettingsSchema>;

export const PPJB_STATUS_META = {
  draf: { label: "PPJB belum dibuat", tone: "bg-neutral-100 text-neutral-700" },
  menunggu_persetujuan: {
    label: "PPJB menunggu persetujuan",
    tone: "bg-warning-100 text-warning-800",
  },
  ditolak: { label: "PPJB ditolak", tone: "bg-danger-100 text-danger-700" },
  disetujui: { label: "PPJB disetujui", tone: "bg-info-100 text-info-800" },
  ditandatangani: { label: "PPJB bermeterai", tone: "bg-success-100 text-success-800" },
} as const;

export const akadSchema = z.object({
  dealId: z.uuid(),
  akadDate: z.iso.date("Isi tanggal akad."),
  ajbNumber: z
    .string()
    .trim()
    .min(2, "Isi nomor akta AJB.")
    .max(60, "Nomor akta maksimal 60 karakter."),
  ajbDate: z.iso.date("Isi tanggal AJB."),
  ppatName: z
    .string()
    .trim()
    .min(2, "Isi nama notaris atau PPAT.")
    .max(120, "Nama maksimal 120 karakter."),
  path: z.string().min(1).max(300).nullish(),
});
export type AkadInput = z.input<typeof akadSchema>;

export const handoverSchema = z.object({
  dealId: z.uuid(),
  date: z.iso.date("Isi tanggal serah terima."),
  keys: z.preprocess(
    (value) => (typeof value === "string" ? Number(value) : value),
    z
      .number("Isi jumlah kunci.")
      .int()
      .min(1, "Isi jumlah kunci, 1 sampai 50.")
      .max(50, "Isi jumlah kunci, 1 sampai 50."),
  ),
  meterElectric: optionalText(40, "Angka meter maksimal 40 karakter."),
  meterWater: optionalText(40, "Angka meter maksimal 40 karakter."),
  note: optionalText(500, "Catatan maksimal 500 karakter."),
});
export type HandoverInput = z.input<typeof handoverSchema>;

export const bastSignedSchema = z.object({
  dealId: z.uuid(),
  path: z.string().min(1, "Unggah PDF BAST bertanda tangan dulu."),
});

export const cancellationRequestSchema = z.object({
  dealId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(10, "Tulis alasan pembatalan, minimal 10 huruf.")
    .max(500, "Alasan maksimal 500 huruf."),
});
export type CancellationRequestInput = z.input<typeof cancellationRequestSchema>;

const percent = (message: string, range = "Penalti antara 0 dan 100 persen.") =>
  z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim()
          ? Number(value.replace(",", "."))
          : undefined
        : value,
    z.number(message).min(0, range).max(100, range),
  );

export const cancellationRulesSchema = z.object({
  feeForfeit: z.boolean(),
  penaltyBooking: percent("Isi penalti tahap booking."),
  penaltySpr: percent("Isi penalti tahap SPR."),
  penaltyPpjb: percent("Isi penalti tahap PPJB."),
});
export type CancellationRulesInput = z.input<typeof cancellationRulesSchema>;

export const refundSchema = z.object({
  requestId: z.uuid(),
  paidOn: z.iso.date("Isi tanggal transfer."),
  path: z.string().min(1, "Unggah bukti transfer refund dulu."),
});

export const transferRequestSchema = z.object({
  dealId: z.uuid(),
  unitId: z.uuid("Pilih unit tujuan."),
  reason: z
    .string()
    .trim()
    .min(10, "Tulis alasan pindah unit, minimal 10 huruf.")
    .max(500, "Alasan maksimal 500 huruf."),
});
export type TransferRequestInput = z.input<typeof transferRequestSchema>;

export const discountRequestSchema = z
  .object({
    dealId: z.uuid(),
    promoId: z.uuid().nullish(),
    amount: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value.trim()
            ? Number(value.replace(/\D/g, ""))
            : null
          : value,
      z.number().int().positive("Isi nominal diskon.").nullish(),
    ),
    reason: optionalText(500, "Alasan maksimal 500 huruf."),
  })
  .superRefine((value, ctx) => {
    if (value.promoId) return;
    if (!value.amount)
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Isi nominal diskon atau pilih promo.",
      });
    if ((value.reason?.length ?? 0) < 10)
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Tulis alasan diskon, minimal 10 huruf.",
      });
  });
export type DiscountRequestInput = z.input<typeof discountRequestSchema>;

export const discountLimitsSchema = z.object({
  maxMarketing: percent("Isi batas diskon marketing.", "Batas diskon antara 0 dan 100 persen."),
  maxManager: percent("Isi batas diskon manajer.", "Batas diskon antara 0 dan 100 persen."),
});
export type DiscountLimitsInput = z.input<typeof discountLimitsSchema>;

export const promoSchema = z
  .object({
    id: z.uuid().nullish(),
    name: z.string().trim().min(2, "Isi nama promo.").max(80, "Nama promo maksimal 80 huruf."),
    kind: z.enum(["nominal", "persen"]),
    value: z.preprocess(
      (value) =>
        typeof value === "string" ? Number(value.replace(",", ".").replace(/[^\d.]/g, "")) : value,
      z.number("Isi nilai promo.").positive("Isi nilai promo."),
    ),
    projectId: z.uuid().nullish(),
    startsOn: z.iso.date("Isi tanggal mulai."),
    endsOn: z.iso.date("Isi tanggal berakhir."),
    isActive: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.endsOn < value.startsOn)
      ctx.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Tanggal berakhir setelah tanggal mulai.",
      });
    if (value.kind === "persen" && value.value > 100)
      ctx.addIssue({ code: "custom", path: ["value"], message: "Persen promo maksimal 100." });
    if (value.kind === "nominal" && !Number.isInteger(value.value))
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Nominal promo dalam rupiah bulat.",
      });
  });
export type PromoInput = z.input<typeof promoSchema>;

export const buyerTransferSchema = sprRequestSchema.extend({
  phone: z
    .string({ error: "Isi nomor HP pembeli baru." })
    .trim()
    .transform((value, ctx) => {
      const phone = normalizePhoneID(value);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid." });
        return z.NEVER;
      }
      return phone;
    }),
  reason: z
    .string()
    .trim()
    .min(10, "Tulis alasan alih nama, minimal 10 huruf.")
    .max(500, "Alasan maksimal 500 huruf."),
  path: z.string().nullish(),
});
export type BuyerTransferInput = z.input<typeof buyerTransferSchema>;
export type BuyerTransferValues = z.output<typeof buyerTransferSchema>;

export const nameTransferFeeSchema = z.object({
  fee: z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim()
          ? Number(value.replace(/\D/g, ""))
          : undefined
        : value,
    z.number("Isi biaya alih nama, boleh 0.").int().min(0, "Biaya tidak boleh negatif."),
  ),
});
export type NameTransferFeeInput = z.input<typeof nameTransferFeeSchema>;

const wholeNumber = (message: string) =>
  z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim()
          ? Number(value.replace(/\D/g, ""))
          : undefined
        : value,
    z.number(message).int(message).min(0, message).optional(),
  );

export const offerSchema = z
  .object({
    leadId: z.uuid("Pilih lead."),
    unitId: z.uuid("Pilih unit."),
    method: z.enum(PAYMENT_METHODS),
    promoId: z
      .union([z.uuid(), z.literal("")])
      .nullish()
      .transform((value) => value || null),
    downPayment: wholeNumber("Isi uang muka dalam rupiah."),
    months: wholeNumber("Isi jumlah bulan."),
    kprTenorYears: wholeNumber("Isi tenor dalam tahun."),
    kprRatePercent: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value.trim()
            ? Number(value.replace(",", "."))
            : undefined
          : value,
      z
        .number("Isi bunga KPR.")
        .min(0, "Bunga KPR 0 sampai 30 persen.")
        .max(30, "Bunga KPR 0 sampai 30 persen.")
        .optional(),
    ),
    note: optionalText(500, "Catatan maksimal 500 huruf."),
  })
  .superRefine((value, ctx) => {
    const need = (
      field: "downPayment" | "months" | "kprTenorYears" | "kprRatePercent",
      message: string,
    ) => {
      if (value[field] === undefined) ctx.addIssue({ code: "custom", path: [field], message });
    };
    if (value.method === "kpr" || value.method === "inhouse")
      need("downPayment", "Isi uang muka dalam rupiah.");
    if (value.method === "cash_bertahap" || value.method === "inhouse")
      need("months", "Isi jumlah bulan.");
    if (value.method === "kpr") {
      need("kprTenorYears", "Isi tenor dalam tahun.");
      need("kprRatePercent", "Isi bunga KPR.");
    }
  });
export type OfferFormInput = z.input<typeof offerSchema>;
export type OfferFormValues = z.output<typeof offerSchema>;

const money = (message: string) =>
  z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim()
          ? Number(value.replace(/\D/g, ""))
          : 0
        : (value ?? 0),
    z.number(message).int(message).min(0, message),
  );

export const consumerAnalysisSchema = z
  .object({
    leadId: z.uuid(),
    unitId: z
      .union([z.uuid(), z.literal("")])
      .nullish()
      .transform((value) => value || null),
    price: money("Isi harga rumah dalam rupiah."),
    fullName: z.string().trim().min(2, "Isi nama sesuai KTP.").max(120, "Nama maksimal 120 huruf."),
    nik: z
      .string()
      .trim()
      .regex(/^(\d{16})?$/, "NIK harus 16 angka.")
      .nullish()
      .transform((value) => value || null),
    birthDate: z
      .string()
      .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Tanggal lahir tidak valid.")
      .nullish()
      .transform((value) => value || null),
    maritalStatus: z.enum(MARITAL_STATUSES, "Pilih status pernikahan."),
    dependents: z.coerce
      .number({ error: "Isi jumlah tanggungan." })
      .int("Jumlah tanggungan tanpa koma.")
      .min(0, "Tanggungan 0 sampai 20 orang.")
      .max(20, "Tanggungan 0 sampai 20 orang."),
    address: optionalText(300, "Alamat maksimal 300 huruf."),
    employmentType: z.enum(EMPLOYMENT_TYPES, "Pilih jenis pekerjaan."),
    employer: optionalText(120, "Nama tempat kerja maksimal 120 huruf."),
    jobTitle: optionalText(80, "Jabatan maksimal 80 huruf."),
    workYears: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value.trim()
            ? Number(value.replace(",", "."))
            : undefined
          : value,
      z
        .number("Isi lama bekerja dalam tahun.")
        .min(0, "Lama bekerja 0 sampai 60 tahun.")
        .max(60, "Lama bekerja 0 sampai 60 tahun.")
        .optional(),
    ),
    monthlyIncome: money("Isi penghasilan per bulan.").refine((value) => value > 0, {
      message: "Isi penghasilan per bulan.",
    }),
    spouseIncome: money("Isi penghasilan pasangan dalam rupiah."),
    otherIncome: money("Isi penghasilan lain dalam rupiah."),
    existingInstallments: money("Isi cicilan berjalan dalam rupiah."),
    livingCost: money("Isi biaya hidup dalam rupiah."),
    dpCapacity: money("Isi kemampuan uang muka dalam rupiah."),
    kprTenorYears: z.coerce
      .number({ error: "Isi tenor dalam tahun." })
      .int("Tenor tanpa koma.")
      .min(1, "Tenor KPR 1 sampai 30 tahun.")
      .max(30, "Tenor KPR 1 sampai 30 tahun."),
    kprRatePercent: z.preprocess(
      (value) => (typeof value === "string" ? Number(value.replace(",", ".")) : value),
      z
        .number("Isi bunga KPR.")
        .min(0, "Bunga KPR 0 sampai 30 persen.")
        .max(30, "Bunga KPR 0 sampai 30 persen."),
    ),
    conclusion: z
      .string()
      .trim()
      .min(10, "Tulis kesimpulan marketing, minimal 10 huruf.")
      .max(1000, "Kesimpulan maksimal 1000 huruf."),
  })
  .superRefine((value, ctx) => {
    if (!value.unitId && value.price <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Pilih unit atau isi harga rumah.",
      });
    }
  });
export type ConsumerAnalysisInput = z.input<typeof consumerAnalysisSchema>;
export type ConsumerAnalysisValues = z.output<typeof consumerAnalysisSchema>;
