"use server";

import {
  BOOKING_FINANCE_ROLES,
  BOOKING_MANAGER_ROLES,
  BOOKING_ROLES,
  CUSTOMER_DOCUMENT_REVIEW_ROLES,
} from "@/config/sales";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  bookingProofSchema,
  bookUnitSchema,
  cancelBookingSchema,
  customerDocumentSchema,
  customerPaymentSchema,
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
