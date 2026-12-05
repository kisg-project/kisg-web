import "server-only";
import type { BookingFeeStatus, DealStatus, PaymentMethod } from "@/config/sales";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface Deal {
  id: string;
  code: string;
  status: DealStatus;
  bookingFeeStatus: BookingFeeStatus;
  bookingFee: number;
  bookingDueAt: string;
  bookingPaidOn: string | null;
  bookingRejectReason: string | null;
  hasProof: boolean;
  finalPrice: number;
  paymentMethod: PaymentMethod;
  cancelReason: string | null;
  createdAt: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  unitCode: string;
  projectName: string;
  marketingId: string | null;
  marketingName: string | null;
}

export async function listDeals(leadId?: string): Promise<Deal[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("deal_list", leadId ? { p_lead: leadId } : {});
  if (error) throw new Error(`Gagal memuat booking: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    code: row.code,
    status: row.status,
    bookingFeeStatus: row.booking_fee_status,
    bookingFee: row.booking_fee,
    bookingDueAt: row.booking_due_at,
    bookingPaidOn: row.booking_paid_on,
    bookingRejectReason: row.booking_reject_reason,
    hasProof: row.has_proof,
    finalPrice: row.final_price,
    paymentMethod: row.payment_method,
    cancelReason: row.cancel_reason,
    createdAt: row.created_at,
    leadId: row.lead_id,
    leadName: row.lead_name,
    leadPhone: row.lead_phone,
    unitCode: row.unit_code,
    projectName: row.project_name,
    marketingId: row.marketing_id,
    marketingName: row.marketing_name,
  }));
}

export async function bookingProofUrl(dealId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deals")
    .select("booking_proof_path")
    .eq("id", dealId)
    .maybeSingle();
  if (!data?.booking_proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.booking_proof_path, 60);
  return signed?.signedUrl ?? null;
}
