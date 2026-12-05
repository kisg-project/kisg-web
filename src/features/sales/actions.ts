"use server";

import { z } from "zod";
import {
  BOOKING_FINANCE_ROLES,
  BOOKING_MANAGER_ROLES,
  BOOKING_ROLES,
  CUSTOMER_DOCUMENT_REVIEW_ROLES,
  KPR_CREATE_ROLES,
  KPR_MANAGE_ROLES,
  RECOMMENDATION_LABEL,
} from "@/config/sales";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { getAnalysisRules, getOfferRules } from "./queries";
import { analyzeConsumer } from "./utils/analysis";
import { calculateOffer } from "./utils/offer";
import {
  consumerAnalysisSchema,
  offerSchema,
  bookingProofSchema,
  bookUnitSchema,
  buyerTransferSchema,
  nameTransferFeeSchema,
  cancelBookingSchema,
  akadSchema,
  bastSignedSchema,
  cancellationRequestSchema,
  cancellationRulesSchema,
  refundSchema,
  transferRequestSchema,
  customerDocumentSchema,
  handoverSchema,
  customerPaymentSchema,
  discountLimitsSchema,
  discountRequestSchema,
  kprAdvanceSchema,
  kprBankSchema,
  kprCreateSchema,
  kprDisburseSchema,
  ppjbRequestSchema,
  ppjbSettingsSchema,
  ppjbSignedSchema,
  promoSchema,
  removeDocumentSchema,
  reviewDocumentSchema,
  paymentRulesSchema,
  scheduleSchema,
  verifyPaymentSchema,
  sprRequestSchema,
  sprSignedSchema,
  sprTermsSchema,
  verifyBookingSchema,
} from "./schemas";

const salesClient = roleActionClient(BOOKING_ROLES);
const managerClient = roleActionClient(BOOKING_MANAGER_ROLES);
const financeClient = roleActionClient(BOOKING_FINANCE_ROLES);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  if (error.code === "23505") return new ActionError("Unit ini baru saja dibooking orang lain.");
  return new Error(`${fallback}: ${error.message}`);
}

export const bookUnitAction = salesClient
  .inputSchema(bookUnitSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("book_unit", {
      p_unit: parsedInput.unitId,
      p_lead: parsedInput.leadId,
      p_method: parsedInput.method,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Booking gagal dibuat");
    return { dealId: data };
  });

export const submitBookingProofAction = salesClient
  .inputSchema(bookingProofSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_booking_proof", {
      p_deal: parsedInput.dealId,
      p_path: parsedInput.path,
      p_paid_on: parsedInput.paidOn,
    });
    if (error) throw rpcError(error, "Bukti booking gagal dikirim");
    return { sent: true };
  });

export const verifyBookingAction = financeClient
  .inputSchema(verifyBookingSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("verify_booking_fee", {
      p_deal: parsedInput.dealId,
      p_accept: parsedInput.accept,
      ...(parsedInput.reason ? { p_reason: parsedInput.reason } : {}),
    });
    if (error) throw rpcError(error, "Verifikasi booking gagal");
    return { accepted: parsedInput.accept };
  });

export const cancelBookingAction = managerClient
  .inputSchema(cancelBookingSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_booking", {
      p_deal: parsedInput.dealId,
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error, "Booking gagal dibatalkan");
    return { cancelled: true };
  });

export const requestSprAction = salesClient
  .inputSchema(sprRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_spr", {
      p_deal: parsedInput.dealId,
      p_full_name: parsedInput.fullName,
      p_nik: parsedInput.nik,
      p_address: parsedInput.address,
      ...(parsedInput.birthPlace ? { p_birth_place: parsedInput.birthPlace } : {}),
      ...(parsedInput.birthDate ? { p_birth_date: parsedInput.birthDate } : {}),
      ...(parsedInput.occupation ? { p_occupation: parsedInput.occupation } : {}),
      ...(parsedInput.email ? { p_email: parsedInput.email } : {}),
    });
    if (error) throw rpcError(error, "SPR gagal diajukan");
    const approvers = await openApprovalAssignees("spr", data);
    await notify(approvers, {
      kind: "persetujuan_baru",
      title: `SPR ${parsedInput.fullName} menunggu persetujuan Anda`,
      body: "Periksa data pembeli dan unit sebelum menyetujui.",
      href: "/portal/persetujuan",
      dedupeKey: `spr:${data}:diajukan`,
      email: true,
    });
    return { requestId: data };
  });

export const recordSprSignedAction = roleActionClient([...BOOKING_ROLES, "finance"])
  .inputSchema(sprSignedSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_spr_signed", {
      p_deal: parsedInput.dealId,
      p_path: parsedInput.path,
      p_meterai_serial: parsedInput.meteraiSerial,
    });
    if (error) throw rpcError(error, "SPR bertanda tangan gagal disimpan");
    return { saved: true };
  });

export const saveSprTermsAction = roleActionClient(["owner"])
  .inputSchema(sprTermsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({ spr_terms: parsedInput.terms, updated_by: ctx.userId })
      .eq("id", true);
    if (error) throw new Error(`Syarat SPR gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const createScheduleAction = salesClient
  .inputSchema(scheduleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("create_payment_schedule", {
      p_deal: parsedInput.dealId,
      p_down_payment: parsedInput.downPayment,
      p_months: parsedInput.months,
      p_start: parsedInput.start,
    });
    if (error) throw rpcError(error, "Jadwal bayar gagal dibuat");
    return { count: data };
  });

export const submitCustomerPaymentAction = roleActionClient([
  ...BOOKING_ROLES,
  ...BOOKING_FINANCE_ROLES,
])
  .inputSchema(customerPaymentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_customer_payment", {
      p_schedule: parsedInput.scheduleId,
      p_amount: parsedInput.amount,
      p_paid_on: parsedInput.paidOn,
      p_path: parsedInput.path,
    });
    if (error) throw rpcError(error, "Pembayaran gagal dikirim");
    return { sent: true };
  });

export const verifyCustomerPaymentAction = financeClient
  .inputSchema(verifyPaymentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("verify_customer_payment", {
      p_payment: parsedInput.paymentId,
      p_accept: parsedInput.accept,
      ...(parsedInput.reason ? { p_reason: parsedInput.reason } : {}),
    });
    if (error) throw rpcError(error, "Verifikasi pembayaran gagal");
    return { accepted: parsedInput.accept };
  });

export const savePaymentRulesAction = roleActionClient(["owner"])
  .inputSchema(paymentRulesSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({
        dp_min_percent: parsedInput.dpMinPercent,
        cash_keras_days: parsedInput.cashKerasDays,
        max_cash_bertahap_months: parsedInput.maxCashBertahapMonths,
        max_inhouse_months: parsedInput.maxInhouseMonths,
        analysis_max_ratio: parsedInput.analysisMaxRatio,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Aturan pembayaran gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const addCustomerDocumentAction = salesClient
  .inputSchema(customerDocumentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("add_customer_document", {
      p_lead: parsedInput.leadId,
      p_kind: parsedInput.kind,
      p_path: parsedInput.path,
      p_mime: parsedInput.mimeType,
      p_size: parsedInput.size,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Berkas gagal disimpan");
    return { documentId: data };
  });

export const reviewCustomerDocumentAction = roleActionClient(CUSTOMER_DOCUMENT_REVIEW_ROLES)
  .inputSchema(reviewDocumentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("review_customer_document", {
      p_document: parsedInput.documentId,
      p_valid: parsedInput.valid,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Pemeriksaan berkas gagal");
    return { valid: parsedInput.valid };
  });

export const removeCustomerDocumentAction = salesClient
  .inputSchema(removeDocumentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_customer_document", {
      p_document: parsedInput.documentId,
    });
    if (error) throw rpcError(error, "Berkas gagal dihapus");
    return { removed: true };
  });

export const saveKprBankAction = roleActionClient(["owner", "admin"])
  .inputSchema(kprBankSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = {
      name: parsedInput.name,
      branch: parsedInput.branch,
      contact_name: parsedInput.contactName,
      contact_phone: parsedInput.contactPhone,
      is_active: parsedInput.isActive,
    };
    const { error } = parsedInput.id
      ? await ctx.supabase.from("kpr_banks").update(row).eq("id", parsedInput.id)
      : await ctx.supabase.from("kpr_banks").insert({ ...row, created_by: ctx.userId });
    if (error?.code === "23505") throw new ActionError("Bank dengan nama ini sudah ada.");
    if (error) throw new Error(`Bank gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const createKprAction = roleActionClient(KPR_CREATE_ROLES)
  .inputSchema(kprCreateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("kpr_create", {
      p_deal: parsedInput.dealId,
      p_bank: parsedInput.bankId,
      p_amount: parsedInput.amount,
      p_tenor: parsedInput.tenor,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Pengajuan KPR gagal");
    return { applicationId: data };
  });

export const advanceKprAction = roleActionClient(KPR_MANAGE_ROLES)
  .inputSchema(kprAdvanceSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("kpr_advance", {
      p_application: parsedInput.applicationId,
      p_stage: parsedInput.stage,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
      ...(parsedInput.approvedAmount ? { p_approved_amount: parsedInput.approvedAmount } : {}),
      ...(parsedInput.sp3kNumber ? { p_sp3k_number: parsedInput.sp3kNumber } : {}),
      ...(parsedInput.sp3kDate ? { p_sp3k_date: parsedInput.sp3kDate } : {}),
      ...(parsedInput.sp3kValidUntil ? { p_sp3k_valid_until: parsedInput.sp3kValidUntil } : {}),
      ...(parsedInput.akadDate ? { p_akad_date: parsedInput.akadDate } : {}),
    });
    if (error) throw rpcError(error, "Tahap KPR gagal diubah");
    return { stage: parsedInput.stage };
  });

export const disburseKprAction = financeClient
  .inputSchema(kprDisburseSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("kpr_disburse", {
      p_application: parsedInput.applicationId,
      p_kind: parsedInput.kind,
      p_label: parsedInput.label,
      p_amount: parsedInput.amount,
      p_date: parsedInput.date,
    });
    if (error) throw rpcError(error, "Pencairan KPR gagal dicatat");
    return { recorded: true };
  });

export const requestPpjbAction = salesClient
  .inputSchema(ppjbRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_ppjb", { p_deal: parsedInput.dealId });
    if (error) throw rpcError(error, "PPJB gagal diajukan");
    const approvers = await openApprovalAssignees("ppjb", data);
    await notify(approvers, {
      kind: "persetujuan_baru",
      title: "PPJB menunggu persetujuan Anda",
      body: "Periksa data pembeli, unit, dan jadwal bayar sebelum menyetujui.",
      href: "/portal/persetujuan",
      dedupeKey: `ppjb:${data}:diajukan`,
      email: true,
    });
    return { requestId: data };
  });

export const recordPpjbSignedAction = roleActionClient([...BOOKING_ROLES, "finance"])
  .inputSchema(ppjbSignedSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_ppjb_signed", {
      p_deal: parsedInput.dealId,
      p_path: parsedInput.path,
      p_meterai_serial: parsedInput.meteraiSerial,
    });
    if (error) throw rpcError(error, "PPJB bertanda tangan gagal disimpan");
    return { saved: true };
  });

export const savePpjbSettingsAction = roleActionClient(["owner"])
  .inputSchema(ppjbSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({
        ppjb_terms: parsedInput.terms,
        ppjb_signer_name: parsedInput.signerName,
        ppjb_signer_title: parsedInput.signerTitle,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Isi PPJB gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const recordAkadAction = roleActionClient([
  "owner",
  "admin",
  "marketing_manager",
  "finance",
  "finance_manager",
])
  .inputSchema(akadSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_akad", {
      p_deal: parsedInput.dealId,
      p_akad_date: parsedInput.akadDate,
      p_ajb_number: parsedInput.ajbNumber,
      p_ajb_date: parsedInput.ajbDate,
      p_ppat_name: parsedInput.ppatName,
      ...(parsedInput.path ? { p_path: parsedInput.path } : {}),
    });
    if (error) throw rpcError(error, "Akad gagal dicatat");
    return { saved: true };
  });

export const recordHandoverAction = managerClient
  .inputSchema(handoverSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("record_handover", {
      p_deal: parsedInput.dealId,
      p_date: parsedInput.date,
      p_keys: parsedInput.keys,
      ...(parsedInput.meterElectric ? { p_meter_electric: parsedInput.meterElectric } : {}),
      ...(parsedInput.meterWater ? { p_meter_water: parsedInput.meterWater } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Serah terima gagal dicatat");
    return { bastNumber: data };
  });

export const recordBastSignedAction = roleActionClient([...BOOKING_MANAGER_ROLES, "finance"])
  .inputSchema(bastSignedSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_bast_signed", {
      p_deal: parsedInput.dealId,
      p_path: parsedInput.path,
    });
    if (error) throw rpcError(error, "BAST bertanda tangan gagal disimpan");
    return { saved: true };
  });

export const requestCancellationAction = salesClient
  .inputSchema(cancellationRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_cancellation", {
      p_deal: parsedInput.dealId,
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error, "Pembatalan gagal diajukan");
    const approvers = await openApprovalAssignees("pembatalan", data);
    await notify(approvers, {
      kind: "persetujuan_baru",
      title: "Pembatalan booking menunggu persetujuan Anda",
      body: "Periksa alasan dan hitungan refund sebelum memutuskan.",
      href: "/portal/persetujuan",
      dedupeKey: `pembatalan:${data}:diajukan`,
      email: true,
    });
    return { requestId: data };
  });

export const saveCancellationRulesAction = roleActionClient(["owner"])
  .inputSchema(cancellationRulesSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({
        cancel_fee_forfeit: parsedInput.feeForfeit,
        cancel_penalty_booking: parsedInput.penaltyBooking,
        cancel_penalty_spr: parsedInput.penaltySpr,
        cancel_penalty_ppjb: parsedInput.penaltyPpjb,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Aturan pembatalan gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const recordRefundAction = financeClient
  .inputSchema(refundSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("record_refund", {
      p_request: parsedInput.requestId,
      p_paid_on: parsedInput.paidOn,
      p_path: parsedInput.path,
    });
    if (error) throw rpcError(error, "Refund gagal dicatat");
    return { saved: true };
  });

export const requestUnitTransferAction = salesClient
  .inputSchema(transferRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_unit_transfer", {
      p_deal: parsedInput.dealId,
      p_unit: parsedInput.unitId,
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error, "Pindah unit gagal diajukan");
    const approvers = await openApprovalAssignees("pindah_unit", data);
    await notify(approvers, {
      kind: "persetujuan_baru",
      title: "Pindah unit menunggu persetujuan Anda",
      body: "Periksa unit tujuan dan uang yang terbawa sebelum memutuskan.",
      href: "/portal/persetujuan",
      dedupeKey: `pindah-unit:${data}:diajukan`,
      email: true,
    });
    return { requestId: data };
  });

export const requestDiscountAction = salesClient
  .inputSchema(discountRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_discount", {
      p_deal: parsedInput.dealId,
      ...(parsedInput.promoId ? { p_promo: parsedInput.promoId } : {}),
      ...(parsedInput.amount && !parsedInput.promoId ? { p_amount: parsedInput.amount } : {}),
      ...(parsedInput.reason ? { p_reason: parsedInput.reason } : {}),
    });
    if (error) throw rpcError(error, "Diskon gagal diajukan");
    const result = z
      .object({ request_id: z.uuid(), applied: z.boolean(), amount: z.number() })
      .parse(data);
    if (!result.applied) {
      const approvers = await openApprovalAssignees("diskon", result.request_id);
      await notify(approvers, {
        kind: "persetujuan_baru",
        title: "Diskon harga menunggu persetujuan Anda",
        body: "Diskon melewati batas peran pengaju.",
        href: "/portal/persetujuan",
        dedupeKey: `diskon:${result.request_id}:diajukan`,
        email: true,
      });
    }
    return { applied: result.applied, amount: result.amount };
  });

export const saveDiscountLimitsAction = roleActionClient(["owner"])
  .inputSchema(discountLimitsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({
        discount_max_marketing: parsedInput.maxMarketing,
        discount_max_manager: parsedInput.maxManager,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Batas diskon gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const savePromoAction = roleActionClient(["owner", "admin"])
  .inputSchema(promoSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = {
      name: parsedInput.name,
      kind: parsedInput.kind,
      amount: parsedInput.kind === "nominal" ? parsedInput.value : null,
      percent: parsedInput.kind === "persen" ? parsedInput.value : null,
      project_id: parsedInput.projectId ?? null,
      starts_on: parsedInput.startsOn,
      ends_on: parsedInput.endsOn,
      is_active: parsedInput.isActive,
    };
    const { error } = parsedInput.id
      ? await ctx.supabase.from("sales_promos").update(row).eq("id", parsedInput.id)
      : await ctx.supabase.from("sales_promos").insert({ ...row, created_by: ctx.userId });
    if (error) throw new Error(`Promo gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const requestBuyerTransferAction = salesClient
  .inputSchema(buyerTransferSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_buyer_transfer", {
      p_deal: parsedInput.dealId,
      p_full_name: parsedInput.fullName,
      p_nik: parsedInput.nik,
      p_address: parsedInput.address,
      p_phone: parsedInput.phone,
      p_reason: parsedInput.reason,
      ...(parsedInput.birthPlace ? { p_birth_place: parsedInput.birthPlace } : {}),
      ...(parsedInput.birthDate ? { p_birth_date: parsedInput.birthDate } : {}),
      ...(parsedInput.occupation ? { p_occupation: parsedInput.occupation } : {}),
      ...(parsedInput.email ? { p_email: parsedInput.email } : {}),
      ...(parsedInput.path ? { p_fee_path: parsedInput.path } : {}),
    });
    if (error) throw rpcError(error, "Alih nama gagal diajukan");
    const approvers = await openApprovalAssignees("alih_nama", data);
    await notify(approvers, {
      kind: "persetujuan_baru",
      title: "Alih nama pembeli menunggu persetujuan Anda",
      body: "Periksa data pembeli baru dan bukti biaya alih nama.",
      href: "/portal/persetujuan",
      dedupeKey: `alih-nama:${data}:diajukan`,
      email: true,
    });
    return { requestId: data };
  });

export const saveNameTransferFeeAction = roleActionClient(["owner"])
  .inputSchema(nameTransferFeeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("sales_settings")
      .update({ name_transfer_fee: parsedInput.fee, updated_by: ctx.userId })
      .eq("id", true);
    if (error) throw new Error(`Biaya alih nama gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const createOfferAction = salesClient
  .inputSchema(offerSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [{ data: unit }, { data: promo }, rules] = await Promise.all([
      ctx.supabase
        .from("units")
        .select("price, project_id")
        .eq("id", parsedInput.unitId)
        .maybeSingle(),
      parsedInput.promoId
        ? ctx.supabase
            .from("sales_promos")
            .select("kind, amount, percent, ends_on, project_id")
            .eq("id", parsedInput.promoId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      getOfferRules(),
    ]);
    if (!unit?.price) throw new ActionError("Unit tidak ditemukan atau harganya belum diisi.");
    if (
      parsedInput.promoId &&
      (!promo || (promo.project_id && promo.project_id !== unit.project_id))
    ) {
      throw new ActionError("Promo tidak berlaku untuk unit ini.");
    }
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    const outcome = calculateOffer(
      {
        method: parsedInput.method,
        listPrice: unit.price,
        promo: promo
          ? {
              kind: promo.kind === "persen" ? "persen" : "nominal",
              amount: promo.amount,
              percent: promo.percent,
              endsOn: promo.ends_on,
            }
          : null,
        downPayment: parsedInput.downPayment ?? 0,
        months: parsedInput.months ?? 0,
        kprTenorYears: parsedInput.kprTenorYears ?? 0,
        kprRatePercent: parsedInput.kprRatePercent ?? 0,
      },
      rules,
      today,
    );
    if (!outcome.ok) throw new ActionError(outcome.message);
    const offer = outcome.value;
    const { data, error } = await ctx.supabase.rpc("create_sales_offer", {
      p_lead: parsedInput.leadId,
      p_unit: parsedInput.unitId,
      p_method: parsedInput.method,
      p_schedule: offer.lines.map((line) => ({
        kind: line.kind,
        label: line.label,
        amount: line.amount,
        dueDate: line.dueDate,
      })),
      p_valid_until: offer.validUntil,
      p_down_payment: offer.downPayment,
      ...(parsedInput.promoId ? { p_promo: parsedInput.promoId } : {}),
      ...(offer.months !== null ? { p_months: offer.months } : {}),
      ...(offer.kprTenorYears !== null ? { p_tenor: offer.kprTenorYears } : {}),
      ...(offer.kprRatePercent !== null ? { p_rate: offer.kprRatePercent } : {}),
      ...(offer.monthlyEstimate !== null ? { p_monthly: offer.monthlyEstimate } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Penawaran gagal dibuat");
    return { offerId: data };
  });

export const requestAnalysisAction = salesClient
  .inputSchema(consumerAnalysisSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [{ data: unit }, rules] = await Promise.all([
      parsedInput.unitId
        ? ctx.supabase.from("units").select("price").eq("id", parsedInput.unitId).maybeSingle()
        : Promise.resolve({ data: null }),
      getAnalysisRules(),
    ]);
    if (parsedInput.unitId && !unit?.price) {
      throw new ActionError("Unit tidak ditemukan atau harganya belum diisi.");
    }
    const price = unit?.price ?? parsedInput.price;
    const result = analyzeConsumer(
      {
        price,
        employment: parsedInput.employmentType,
        monthlyIncome: parsedInput.monthlyIncome,
        spouseIncome: parsedInput.spouseIncome,
        otherIncome: parsedInput.otherIncome,
        existingInstallments: parsedInput.existingInstallments,
        livingCost: parsedInput.livingCost,
        dpCapacity: parsedInput.dpCapacity,
        kprTenorYears: parsedInput.kprTenorYears,
        kprRatePercent: parsedInput.kprRatePercent,
      },
      rules,
    );
    const { data, error } = await ctx.supabase.rpc("request_consumer_analysis", {
      p_lead: parsedInput.leadId,
      p_price: price,
      p_full_name: parsedInput.fullName,
      p_marital_status: parsedInput.maritalStatus,
      p_employment_type: parsedInput.employmentType,
      p_monthly_income: parsedInput.monthlyIncome,
      p_kpr_tenor_years: parsedInput.kprTenorYears,
      p_kpr_rate_percent: parsedInput.kprRatePercent,
      p_kpr_installment: result.kprInstallment,
      p_recommendation: result.recommendation,
      p_conclusion: parsedInput.conclusion,
      p_dependents: parsedInput.dependents,
      p_spouse_income: parsedInput.spouseIncome,
      p_other_income: parsedInput.otherIncome,
      p_existing_installments: parsedInput.existingInstallments,
      p_living_cost: parsedInput.livingCost,
      p_dp_capacity: parsedInput.dpCapacity,
      p_reasons: result.reasons,
      ...(parsedInput.unitId ? { p_unit: parsedInput.unitId } : {}),
      ...(parsedInput.nik ? { p_nik: parsedInput.nik } : {}),
      ...(parsedInput.birthDate ? { p_birth_date: parsedInput.birthDate } : {}),
      ...(parsedInput.address ? { p_address: parsedInput.address } : {}),
      ...(parsedInput.employer ? { p_employer: parsedInput.employer } : {}),
      ...(parsedInput.jobTitle ? { p_job_title: parsedInput.jobTitle } : {}),
      ...(parsedInput.workYears !== undefined ? { p_work_years: parsedInput.workYears } : {}),
    });
    if (error) throw rpcError(error, "Analisa konsumen gagal diajukan");
    const assignees = await openApprovalAssignees("analisa_konsumen", data);
    await notify(assignees, {
      kind: "persetujuan_baru",
      title: "Analisa konsumen menunggu persetujuan Anda",
      body: `${parsedInput.fullName}, rekomendasi ${RECOMMENDATION_LABEL[result.recommendation].toLowerCase()}.`,
      href: "/portal/persetujuan",
      dedupeKey: `analisa-konsumen:${data}:diajukan`,
      email: true,
    });
    return { analysisId: data };
  });
