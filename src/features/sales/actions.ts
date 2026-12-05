"use server";

import { BOOKING_FINANCE_ROLES, BOOKING_MANAGER_ROLES, BOOKING_ROLES } from "@/config/sales";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  bookingProofSchema,
  bookUnitSchema,
  cancelBookingSchema,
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
