import "server-only";
import { z } from "zod";
import {
  EMPLOYMENT_TYPES,
  MARITAL_STATUSES,
  PAYMENT_METHODS,
  type BookingFeeStatus,
  type CustomerDocumentKind,
  type CustomerDocumentStatus,
  type CustomerPaymentStatus,
  type EmploymentType,
  type KprDisbursementKind,
  type KprStage,
  type DealStatus,
  type InstallmentStatus,
  type MaritalStatus,
  type PaymentMethod,
  type ScheduleKind,
} from "@/config/sales";
import type { SprStatus } from "./schemas";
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
  buyer: DealBuyer | null;
}

export async function listDeals(leadId?: string): Promise<Deal[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("deal_list", leadId ? { p_lead: leadId } : {});
  if (error) throw new Error(`Gagal memuat booking: ${error.message}`);
  const { data: buyers } = data.length
    ? await supabase
        .from("deal_buyers")
        .select(
          "deal_id, full_name, nik, address, birth_place, birth_date, occupation, phone, email",
        )
        .in(
          "deal_id",
          data.map((row) => row.id),
        )
    : { data: [] };
  const buyerOf = new Map(
    (buyers ?? []).map((row) => [
      row.deal_id,
      {
        fullName: row.full_name,
        nik: row.nik,
        address: row.address,
        birthPlace: row.birth_place,
        birthDate: row.birth_date,
        occupation: row.occupation,
        phone: row.phone,
        email: row.email,
      },
    ]),
  );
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
    buyer: buyerOf.get(row.id) ?? null,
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

export interface DealSpr {
  status: SprStatus;
  number: string | null;
  hasSigned: boolean;
  meteraiSerial: string | null;
  ppjb: { status: SprStatus; number: string | null; hasSigned: boolean };
}

export async function sprStates(dealIds: readonly string[]): Promise<Map<string, DealSpr>> {
  if (dealIds.length === 0) return new Map();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deals")
    .select(
      "id, spr_status, spr_number, spr_signed_path, spr_meterai_serial, ppjb_status, ppjb_number, ppjb_signed_path",
    )
    .in("id", [...dealIds]);
  return new Map(
    (data ?? []).map((row) => [
      row.id,
      {
        status: row.spr_status,
        number: row.spr_number,
        hasSigned: Boolean(row.spr_signed_path),
        meteraiSerial: row.spr_meterai_serial,
        ppjb: {
          status: row.ppjb_status,
          number: row.ppjb_number,
          hasSigned: Boolean(row.ppjb_signed_path),
        },
      },
    ]),
  );
}

export async function getSprTerms(): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select("spr_terms")
    .eq("id", true)
    .maybeSingle();
  return data?.spr_terms ?? "";
}

export interface SprRequestDetail {
  id: string;
  dealId: string;
  dealCode: string;
  unitCode: string;
  projectName: string;
  buyerName: string | null;
  buyerNik: string | null;
  finalPrice: number;
  bookingFee: number;
  paymentMethod: PaymentMethod;
  requestedByName: string | null;
  createdAt: string;
}

export async function getSprRequestsByIds(ids: readonly string[]): Promise<SprRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("spr_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    unitCode: row.unit_code,
    projectName: row.project_name,
    buyerName: row.buyer_name,
    buyerNik: row.buyer_nik,
    finalPrice: row.final_price,
    bookingFee: row.booking_fee,
    paymentMethod: row.payment_method,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export interface SprDocument {
  sprNumber: string;
  dealCode: string;
  projectName: string;
  unitCode: string;
  typeName: string | null;
  landArea: number | null;
  buildingArea: number | null;
  finalPrice: number;
  bookingFee: number;
  paymentMethod: PaymentMethod;
  buyer: {
    fullName: string;
    nik: string;
    address: string;
    birthPlace: string | null;
    birthDate: string | null;
    occupation: string | null;
    phone: string;
    email: string | null;
  };
  terms: string;
  approval: { signerName: string; signerRole: string; signedAt: string; verifyCode: string } | null;
}

export async function getSprDocument(dealId: string): Promise<SprDocument | null> {
  const supabase = await createSupabaseServerClient();
  const { data: deal } = await supabase
    .from("deals")
    .select(
      "id, code, spr_number, final_price, booking_fee, payment_method, unit:units(code, land_area, building_area, unit_type:unit_types(name)), project:projects(name), buyer:deal_buyers(full_name, nik, address, birth_place, birth_date, occupation, phone, email)",
    )
    .eq("id", dealId)
    .maybeSingle();
  if (!deal?.spr_number || !deal.buyer) return null;
  const [{ data: request }, terms] = await Promise.all([
    supabase
      .from("spr_requests")
      .select("id")
      .eq("deal_id", dealId)
      .eq("status", "disetujui")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getSprTerms(),
  ]);
  const { data: stamp } = request
    ? await supabase
        .from("approval_stamps")
        .select("signer_name, signer_role, signed_at, verify_code")
        .eq("doc_type", "spr")
        .eq("doc_id", request.id)
        .eq("decision", "disetujui")
        .order("signed_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  return {
    sprNumber: deal.spr_number,
    dealCode: deal.code,
    projectName: deal.project.name,
    unitCode: deal.unit.code,
    typeName: deal.unit.unit_type?.name ?? null,
    landArea: deal.unit.land_area,
    buildingArea: deal.unit.building_area,
    finalPrice: deal.final_price,
    bookingFee: deal.booking_fee,
    paymentMethod: deal.payment_method,
    buyer: {
      fullName: deal.buyer.full_name,
      nik: deal.buyer.nik,
      address: deal.buyer.address,
      birthPlace: deal.buyer.birth_place,
      birthDate: deal.buyer.birth_date,
      occupation: deal.buyer.occupation,
      phone: deal.buyer.phone,
      email: deal.buyer.email,
    },
    terms,
    approval: stamp
      ? {
          signerName: stamp.signer_name,
          signerRole: stamp.signer_role,
          signedAt: stamp.signed_at,
          verifyCode: stamp.verify_code,
        }
      : null,
  };
}

export async function sprSignedUrl(dealId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deals")
    .select("spr_signed_path")
    .eq("id", dealId)
    .maybeSingle();
  if (!data?.spr_signed_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.spr_signed_path, 60);
  return signed?.signedUrl ?? null;
}

export interface ScheduleItem {
  id: string;
  seq: number;
  kind: ScheduleKind;
  label: string;
  amount: number;
  dueDate: string | null;
  paidAmount: number;
  status: InstallmentStatus;
}

export interface CustomerPayment {
  id: string;
  scheduleId: string;
  amount: number;
  paidOn: string;
  status: CustomerPaymentStatus;
  rejectReason: string | null;
  createdAt: string;
  hasProof: boolean;
}

export interface PaymentRules {
  dpMinPercent: number;
  cashKerasDays: number;
  maxCashBertahapMonths: number;
  maxInhouseMonths: number;
  analysisMaxRatio: number;
}

export interface DealDetail {
  deal: Deal;
  spr: DealSpr | null;
  buyerName: string | null;
  buyerPhone: string | null;
  schedule: ScheduleItem[];
  payments: CustomerPayment[];
  rules: PaymentRules;
}

export async function getPaymentRules(): Promise<PaymentRules> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select(
      "dp_min_percent, cash_keras_days, max_cash_bertahap_months, max_inhouse_months, analysis_max_ratio",
    )
    .eq("id", true)
    .maybeSingle();
  return {
    dpMinPercent: data?.dp_min_percent ?? 10,
    cashKerasDays: data?.cash_keras_days ?? 30,
    maxCashBertahapMonths: data?.max_cash_bertahap_months ?? 12,
    maxInhouseMonths: data?.max_inhouse_months ?? 36,
    analysisMaxRatio: data?.analysis_max_ratio ?? 35,
  };
}

export async function getDealDetail(dealId: string): Promise<DealDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: own } = await supabase
    .from("deals")
    .select("lead_id")
    .eq("id", dealId)
    .maybeSingle();
  if (!own) return null;
  const deals = await listDeals(own.lead_id);
  const deal = deals.find((item) => item.id === dealId);
  if (!deal) return null;
  const [spr, buyer, schedule, payments, rules] = await Promise.all([
    sprStates([dealId]),
    supabase.from("deal_buyers").select("full_name, phone").eq("deal_id", dealId).maybeSingle(),
    supabase
      .from("payment_schedules")
      .select("id, seq, kind, label, amount, due_date, paid_amount, status")
      .eq("deal_id", dealId)
      .order("seq"),
    supabase
      .from("customer_payments")
      .select("id, schedule_id, amount, paid_on, status, reject_reason, created_at, proof_path")
      .eq("deal_id", dealId)
      .order("created_at", { ascending: false }),
    getPaymentRules(),
  ]);
  return {
    deal,
    spr: spr.get(dealId) ?? null,
    buyerName: buyer.data?.full_name ?? null,
    buyerPhone: buyer.data?.phone ?? null,
    schedule: (schedule.data ?? []).map((row) => ({
      id: row.id,
      seq: row.seq,
      kind: row.kind,
      label: row.label,
      amount: row.amount,
      dueDate: row.due_date,
      paidAmount: row.paid_amount,
      status: row.status,
    })),
    payments: (payments.data ?? []).map((row) => ({
      id: row.id,
      scheduleId: row.schedule_id,
      amount: row.amount,
      paidOn: row.paid_on,
      status: row.status,
      rejectReason: row.reject_reason,
      createdAt: row.created_at,
      hasProof: Boolean(row.proof_path),
    })),
    rules,
  };
}

export async function paymentProofUrl(paymentId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("customer_payments")
    .select("proof_path")
    .eq("id", paymentId)
    .maybeSingle();
  if (!data?.proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.proof_path, 60);
  return signed?.signedUrl ?? null;
}

export interface CustomerDocument {
  id: string;
  kind: CustomerDocumentKind;
  note: string | null;
  mimeType: string;
  status: CustomerDocumentStatus;
  reviewNote: string | null;
  createdAt: string;
  createdBy: string | null;
}

export async function listCustomerDocuments(leadId: string): Promise<CustomerDocument[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customer_documents")
    .select("id, kind, note, mime_type, status, review_note, created_at, created_by")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat berkas konsumen: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    note: row.note,
    mimeType: row.mime_type,
    status: row.status,
    reviewNote: row.review_note,
    createdAt: row.created_at,
    createdBy: row.created_by,
  }));
}

export async function customerDocumentUrl(documentId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("customer_documents")
    .select("path")
    .eq("id", documentId)
    .maybeSingle();
  if (!data?.path) return null;
  const { data: signed } = await supabase.storage
    .from("customer-documents")
    .createSignedUrl(data.path, 60);
  return signed?.signedUrl ?? null;
}

export interface KprBank {
  id: string;
  name: string;
  branch: string | null;
  contactName: string | null;
  contactPhone: string | null;
  isActive: boolean;
}

export async function listKprBanks(): Promise<KprBank[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kpr_banks")
    .select("id, name, branch, contact_name, contact_phone, is_active")
    .order("name");
  if (error) throw new Error(`Gagal memuat bank KPR: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    branch: row.branch,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    isActive: row.is_active,
  }));
}

export interface KprApplication {
  id: string;
  dealId: string;
  bankName: string;
  requestedAmount: number;
  tenorMonths: number;
  stage: KprStage;
  approvedAmount: number | null;
  sp3kNumber: string | null;
  sp3kDate: string | null;
  sp3kValidUntil: string | null;
  akadDate: string | null;
  rejectReason: string | null;
  note: string | null;
  createdAt: string;
  disbursed: number;
  events: { id: string; stage: KprStage; note: string | null; createdAt: string }[];
  disbursements: {
    id: string;
    kind: KprDisbursementKind;
    label: string;
    amount: number;
    disbursedOn: string;
  }[];
}

export async function listKprApplications(dealId?: string): Promise<KprApplication[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("kpr_applications")
    .select(
      "id, deal_id, requested_amount, tenor_months, stage, approved_amount, sp3k_number, sp3k_date, sp3k_valid_until, akad_date, reject_reason, note, created_at, bank:kpr_banks(name), kpr_events(id, stage, note, created_at), kpr_disbursements(id, kind, label, amount, disbursed_on)",
    )
    .order("created_at", { ascending: false });
  if (dealId) query = query.eq("deal_id", dealId);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat pengajuan KPR: ${error.message}`);
  return data.map((row) => {
    const disbursements = [...row.kpr_disbursements]
      .sort((a, b) => a.disbursed_on.localeCompare(b.disbursed_on))
      .map((item) => ({
        id: item.id,
        kind: item.kind,
        label: item.label,
        amount: item.amount,
        disbursedOn: item.disbursed_on,
      }));
    return {
      id: row.id,
      dealId: row.deal_id,
      bankName: row.bank.name,
      requestedAmount: row.requested_amount,
      tenorMonths: row.tenor_months,
      stage: row.stage,
      approvedAmount: row.approved_amount,
      sp3kNumber: row.sp3k_number,
      sp3kDate: row.sp3k_date,
      sp3kValidUntil: row.sp3k_valid_until,
      akadDate: row.akad_date,
      rejectReason: row.reject_reason,
      note: row.note,
      createdAt: row.created_at,
      disbursed: disbursements.reduce((sum, item) => sum + item.amount, 0),
      events: [...row.kpr_events]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((item) => ({
          id: item.id,
          stage: item.stage,
          note: item.note,
          createdAt: item.created_at,
        })),
      disbursements,
    };
  });
}

export interface PpjbSettings {
  terms: string;
  signerName: string;
  signerTitle: string;
}

export async function getPpjbSettings(): Promise<PpjbSettings> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select("ppjb_terms, ppjb_signer_name, ppjb_signer_title")
    .eq("id", true)
    .maybeSingle();
  return {
    terms: data?.ppjb_terms ?? "",
    signerName: data?.ppjb_signer_name ?? "",
    signerTitle: data?.ppjb_signer_title ?? "",
  };
}

export interface PpjbRequestDetail {
  id: string;
  dealId: string;
  dealCode: string;
  sprNumber: string | null;
  unitCode: string;
  projectName: string;
  buyerName: string | null;
  finalPrice: number;
  paymentMethod: PaymentMethod;
  requestedByName: string | null;
  createdAt: string;
}

export async function getPpjbRequestsByIds(ids: readonly string[]): Promise<PpjbRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("ppjb_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    sprNumber: row.spr_number,
    unitCode: row.unit_code,
    projectName: row.project_name,
    buyerName: row.buyer_name,
    finalPrice: row.final_price,
    paymentMethod: row.payment_method,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export interface PpjbDocument extends Omit<SprDocument, "sprNumber" | "terms"> {
  ppjbNumber: string;
  sprNumber: string | null;
  terms: string;
  signerName: string;
  signerTitle: string;
  schedule: { label: string; amount: number; dueDate: string | null }[];
}

export async function getPpjbDocument(dealId: string): Promise<PpjbDocument | null> {
  const supabase = await createSupabaseServerClient();
  const { data: deal } = await supabase
    .from("deals")
    .select(
      "id, code, spr_number, ppjb_number, final_price, booking_fee, payment_method, unit:units(code, land_area, building_area, unit_type:unit_types(name)), project:projects(name), buyer:deal_buyers(full_name, nik, address, birth_place, birth_date, occupation, phone, email)",
    )
    .eq("id", dealId)
    .maybeSingle();
  if (!deal?.ppjb_number || !deal.buyer) return null;
  const [{ data: request }, settings, { data: schedule }] = await Promise.all([
    supabase
      .from("ppjb_requests")
      .select("id")
      .eq("deal_id", dealId)
      .eq("status", "disetujui")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getPpjbSettings(),
    supabase
      .from("payment_schedules")
      .select("label, amount, due_date")
      .eq("deal_id", dealId)
      .order("seq"),
  ]);
  const { data: stamp } = request
    ? await supabase
        .from("approval_stamps")
        .select("signer_name, signer_role, signed_at, verify_code")
        .eq("doc_type", "ppjb")
        .eq("doc_id", request.id)
        .eq("decision", "disetujui")
        .order("signed_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  return {
    ppjbNumber: deal.ppjb_number,
    sprNumber: deal.spr_number,
    dealCode: deal.code,
    projectName: deal.project.name,
    unitCode: deal.unit.code,
    typeName: deal.unit.unit_type?.name ?? null,
    landArea: deal.unit.land_area,
    buildingArea: deal.unit.building_area,
    finalPrice: deal.final_price,
    bookingFee: deal.booking_fee,
    paymentMethod: deal.payment_method,
    buyer: {
      fullName: deal.buyer.full_name,
      nik: deal.buyer.nik,
      address: deal.buyer.address,
      birthPlace: deal.buyer.birth_place,
      birthDate: deal.buyer.birth_date,
      occupation: deal.buyer.occupation,
      phone: deal.buyer.phone,
      email: deal.buyer.email,
    },
    terms: settings.terms,
    signerName: settings.signerName,
    signerTitle: settings.signerTitle,
    schedule: (schedule ?? []).map((row) => ({
      label: row.label,
      amount: row.amount,
      dueDate: row.due_date,
    })),
    approval: stamp
      ? {
          signerName: stamp.signer_name,
          signerRole: stamp.signer_role,
          signedAt: stamp.signed_at,
          verifyCode: stamp.verify_code,
        }
      : null,
  };
}

export async function ppjbSignedUrl(dealId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deals")
    .select("ppjb_signed_path")
    .eq("id", dealId)
    .maybeSingle();
  if (!data?.ppjb_signed_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.ppjb_signed_path, 60);
  return signed?.signedUrl ?? null;
}

export interface DealClosing {
  akadDate: string | null;
  ajbNumber: string | null;
  ajbDate: string | null;
  ppatName: string | null;
  hasAjbScan: boolean;
  handoverDate: string | null;
  bastNumber: string | null;
  bastKeys: number | null;
  meterElectric: string | null;
  meterWater: string | null;
  bastNote: string | null;
  hasBastSigned: boolean;
  ppjbSigned: boolean;
}

export async function getDealClosing(dealId: string): Promise<DealClosing | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deals")
    .select(
      "akad_date, ajb_number, ajb_date, ppat_name, ajb_path, handover_date, bast_number, bast_keys, bast_meter_electric, bast_meter_water, bast_note, bast_signed_path, ppjb_status",
    )
    .eq("id", dealId)
    .maybeSingle();
  if (!data) return null;
  return {
    akadDate: data.akad_date,
    ajbNumber: data.ajb_number,
    ajbDate: data.ajb_date,
    ppatName: data.ppat_name,
    hasAjbScan: Boolean(data.ajb_path),
    handoverDate: data.handover_date,
    bastNumber: data.bast_number,
    bastKeys: data.bast_keys,
    meterElectric: data.bast_meter_electric,
    meterWater: data.bast_meter_water,
    bastNote: data.bast_note,
    hasBastSigned: Boolean(data.bast_signed_path),
    ppjbSigned: data.ppjb_status === "ditandatangani",
  };
}

export interface BastDocument {
  bastNumber: string;
  dealCode: string;
  projectName: string;
  unitCode: string;
  typeName: string | null;
  landArea: number | null;
  buildingArea: number | null;
  buyer: { fullName: string; nik: string; address: string; phone: string };
  signerName: string;
  signerTitle: string;
  ppjbNumber: string | null;
  akadDate: string | null;
  ajbNumber: string | null;
  ppatName: string | null;
  handoverDate: string;
  keys: number;
  meterElectric: string | null;
  meterWater: string | null;
  note: string | null;
}

export async function getBastDocument(dealId: string): Promise<BastDocument | null> {
  const supabase = await createSupabaseServerClient();
  const [{ data: deal }, settings] = await Promise.all([
    supabase
      .from("deals")
      .select(
        "code, ppjb_number, akad_date, ajb_number, ppat_name, handover_date, bast_number, bast_keys, bast_meter_electric, bast_meter_water, bast_note, unit:units(code, land_area, building_area, unit_type:unit_types(name)), project:projects(name), buyer:deal_buyers(full_name, nik, address, phone)",
      )
      .eq("id", dealId)
      .maybeSingle(),
    getPpjbSettings(),
  ]);
  if (!deal?.bast_number || !deal.handover_date || !deal.bast_keys || !deal.buyer) return null;
  return {
    bastNumber: deal.bast_number,
    dealCode: deal.code,
    projectName: deal.project.name,
    unitCode: deal.unit.code,
    typeName: deal.unit.unit_type?.name ?? null,
    landArea: deal.unit.land_area,
    buildingArea: deal.unit.building_area,
    buyer: {
      fullName: deal.buyer.full_name,
      nik: deal.buyer.nik,
      address: deal.buyer.address,
      phone: deal.buyer.phone,
    },
    signerName: settings.signerName,
    signerTitle: settings.signerTitle,
    ppjbNumber: deal.ppjb_number,
    akadDate: deal.akad_date,
    ajbNumber: deal.ajb_number,
    ppatName: deal.ppat_name,
    handoverDate: deal.handover_date,
    keys: deal.bast_keys,
    meterElectric: deal.bast_meter_electric,
    meterWater: deal.bast_meter_water,
    note: deal.bast_note,
  };
}

async function dealFileUrl(
  dealId: string,
  column: "ajb_path" | "bast_signed_path",
): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("deals").select(column).eq("id", dealId).maybeSingle();
  const path = data ? (data as Record<string, string | null>)[column] : null;
  if (!path) return null;
  const { data: signed } = await supabase.storage.from("sales-documents").createSignedUrl(path, 60);
  return signed?.signedUrl ?? null;
}

export function ajbScanUrl(dealId: string): Promise<string | null> {
  return dealFileUrl(dealId, "ajb_path");
}

export function bastSignedUrl(dealId: string): Promise<string | null> {
  return dealFileUrl(dealId, "bast_signed_path");
}

export interface CancellationRules {
  feeForfeit: boolean | null;
  penaltyBooking: number | null;
  penaltySpr: number | null;
  penaltyPpjb: number | null;
}

export async function getCancellationRules(): Promise<CancellationRules> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select("cancel_fee_forfeit, cancel_penalty_booking, cancel_penalty_spr, cancel_penalty_ppjb")
    .eq("id", true)
    .maybeSingle();
  return {
    feeForfeit: data?.cancel_fee_forfeit ?? null,
    penaltyBooking: data?.cancel_penalty_booking ?? null,
    penaltySpr: data?.cancel_penalty_spr ?? null,
    penaltyPpjb: data?.cancel_penalty_ppjb ?? null,
  };
}

export interface Cancellation {
  id: string;
  reason: string;
  stage: DealStatus;
  paidTotal: number;
  forfeit: number;
  penalty: number;
  refundAmount: number;
  status: "menunggu" | "disetujui" | "ditolak";
  decisionNote: string | null;
  refundPaidOn: string | null;
  hasRefundProof: boolean;
  createdAt: string;
}

export async function listCancellations(dealId: string): Promise<Cancellation[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cancellation_requests")
    .select(
      "id, reason, stage, paid_total, forfeit, penalty, refund_amount, status, decision_note, refund_paid_on, refund_proof_path, created_at",
    )
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat pembatalan: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    reason: row.reason,
    stage: row.stage,
    paidTotal: row.paid_total,
    forfeit: row.forfeit,
    penalty: row.penalty,
    refundAmount: row.refund_amount,
    status: row.status,
    decisionNote: row.decision_note,
    refundPaidOn: row.refund_paid_on,
    hasRefundProof: Boolean(row.refund_proof_path),
    createdAt: row.created_at,
  }));
}

export interface CancellationRequestDetail {
  id: string;
  dealId: string;
  dealCode: string;
  unitCode: string;
  projectName: string;
  buyerName: string;
  reason: string;
  stage: DealStatus;
  paidTotal: number;
  forfeit: number;
  penalty: number;
  refundAmount: number;
  requestedByName: string | null;
  createdAt: string;
}

export async function getCancellationRequestsByIds(
  ids: readonly string[],
): Promise<CancellationRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("cancellation_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    unitCode: row.unit_code,
    projectName: row.project_name,
    buyerName: row.buyer_name,
    reason: row.reason,
    stage: row.stage,
    paidTotal: row.paid_total,
    forfeit: row.forfeit,
    penalty: row.penalty,
    refundAmount: row.refund_amount,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export async function refundProofUrl(requestId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("cancellation_requests")
    .select("refund_proof_path")
    .eq("id", requestId)
    .maybeSingle();
  if (!data?.refund_proof_path) return null;
  const { data: signed } = await supabase.storage
    .from("sales-documents")
    .createSignedUrl(data.refund_proof_path, 60);
  return signed?.signedUrl ?? null;
}

export interface UnitOption {
  id: string;
  code: string;
  projectName: string;
  price: number;
}

export async function listAvailableUnits(): Promise<UnitOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("units")
    .select("id, code, price, project:projects(name)")
    .eq("status", "tersedia")
    .is("deleted_at", null)
    .not("price", "is", null)
    .order("code");
  if (error) throw new Error(`Gagal memuat unit tersedia: ${error.message}`);
  return data.flatMap((row) =>
    row.price
      ? [{ id: row.id, code: row.code, projectName: row.project.name, price: row.price }]
      : [],
  );
}

export interface UnitTransfer {
  id: string;
  oldUnitCode: string;
  newUnitCode: string;
  reason: string;
  creditAmount: number;
  newFinalPrice: number;
  status: "menunggu" | "disetujui" | "ditolak";
  decisionNote: string | null;
  newDealId: string | null;
  createdAt: string;
}

export async function listTransfers(dealId: string): Promise<UnitTransfer[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("transfer_requests")
    .select(
      "id, reason, credit_amount, new_list_price, discount, status, decision_note, new_deal_id, created_at, old_unit:units!transfer_requests_old_unit_id_fkey(code), new_unit:units!transfer_requests_new_unit_id_fkey(code)",
    )
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat pindah unit: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    oldUnitCode: row.old_unit.code,
    newUnitCode: row.new_unit.code,
    reason: row.reason,
    creditAmount: row.credit_amount,
    newFinalPrice: row.new_list_price - row.discount,
    status: row.status,
    decisionNote: row.decision_note,
    newDealId: row.new_deal_id,
    createdAt: row.created_at,
  }));
}

export interface TransferRequestDetail {
  id: string;
  dealId: string;
  dealCode: string;
  oldUnitCode: string;
  newUnitCode: string;
  projectName: string;
  buyerName: string;
  reason: string;
  creditAmount: number;
  newFinalPrice: number;
  requestedByName: string | null;
  createdAt: string;
}

export async function getTransferRequestsByIds(
  ids: readonly string[],
): Promise<TransferRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("transfer_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    oldUnitCode: row.old_unit_code,
    newUnitCode: row.new_unit_code,
    projectName: row.project_name,
    buyerName: row.buyer_name,
    reason: row.reason,
    creditAmount: row.credit_amount,
    newFinalPrice: row.new_list_price - row.discount,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export interface DiscountLimits {
  maxMarketing: number | null;
  maxManager: number | null;
}

export async function getDiscountLimits(): Promise<DiscountLimits> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select("discount_max_marketing, discount_max_manager")
    .eq("id", true)
    .maybeSingle();
  return {
    maxMarketing: data?.discount_max_marketing ?? null,
    maxManager: data?.discount_max_manager ?? null,
  };
}

export interface Promo {
  id: string;
  name: string;
  kind: "nominal" | "persen";
  amount: number | null;
  percent: number | null;
  projectId: string | null;
  projectName: string | null;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
}

export async function listPromos(): Promise<Promo[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sales_promos")
    .select(
      "id, name, kind, amount, percent, project_id, starts_on, ends_on, is_active, project:projects(name)",
    )
    .order("ends_on", { ascending: false });
  if (error) throw new Error(`Gagal memuat promo: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind === "persen" ? "persen" : "nominal",
    amount: row.amount,
    percent: row.percent,
    projectId: row.project_id,
    projectName: row.project?.name ?? null,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    isActive: row.is_active,
  }));
}

export async function listPromoProjects(): Promise<{ id: string; name: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .eq("status", "tersedia")
    .is("deleted_at", null)
    .order("sort_order");
  return data ?? [];
}

export async function listPromosForDeal(dealId: string): Promise<Promo[]> {
  const supabase = await createSupabaseServerClient();
  const { data: deal } = await supabase
    .from("deals")
    .select("project_id")
    .eq("id", dealId)
    .maybeSingle();
  if (!deal) return [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const promos = await listPromos();
  return promos.filter(
    (promo) =>
      promo.isActive &&
      promo.startsOn <= today &&
      promo.endsOn >= today &&
      (promo.projectId === null || promo.projectId === deal.project_id),
  );
}

export interface DiscountRequest {
  id: string;
  amount: number;
  reason: string | null;
  promoName: string | null;
  status: "menunggu" | "disetujui" | "ditolak";
  autoApproved: boolean;
  decisionNote: string | null;
  createdAt: string;
}

export async function listDiscounts(dealId: string): Promise<DiscountRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("discount_requests")
    .select(
      "id, amount, reason, status, auto_approved, decision_note, created_at, promo:sales_promos(name)",
    )
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat diskon: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    amount: row.amount,
    reason: row.reason,
    promoName: row.promo?.name ?? null,
    status: row.status,
    autoApproved: row.auto_approved,
    decisionNote: row.decision_note,
    createdAt: row.created_at,
  }));
}

export interface DiscountRequestDetail {
  id: string;
  dealId: string;
  dealCode: string;
  unitCode: string;
  projectName: string;
  buyerName: string;
  listPrice: number;
  currentDiscount: number;
  amount: number;
  reason: string | null;
  requestedByName: string | null;
  createdAt: string;
}

export async function getDiscountRequestsByIds(
  ids: readonly string[],
): Promise<DiscountRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("discount_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    unitCode: row.unit_code,
    projectName: row.project_name,
    buyerName: row.buyer_name,
    listPrice: row.list_price,
    currentDiscount: row.current_discount,
    amount: row.amount,
    reason: row.reason,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export async function getNameTransferFee(): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sales_settings")
    .select("name_transfer_fee")
    .eq("id", true)
    .maybeSingle();
  return data?.name_transfer_fee ?? null;
}

export interface DealBuyer {
  fullName: string;
  nik: string;
  address: string;
  birthPlace: string | null;
  birthDate: string | null;
  occupation: string | null;
  phone: string;
  email: string | null;
}

export async function getDealBuyer(dealId: string): Promise<DealBuyer | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("deal_buyers")
    .select("full_name, nik, address, birth_place, birth_date, occupation, phone, email")
    .eq("deal_id", dealId)
    .maybeSingle();
  if (!data) return null;
  return {
    fullName: data.full_name,
    nik: data.nik,
    address: data.address,
    birthPlace: data.birth_place,
    birthDate: data.birth_date,
    occupation: data.occupation,
    phone: data.phone,
    email: data.email,
  };
}

const oldDocumentsSchema = z
  .object({
    spr_number: z.string().nullable().catch(null),
    spr_signed_path: z.string().nullable().catch(null),
    ppjb_number: z.string().nullable().catch(null),
    ppjb_signed_path: z.string().nullable().catch(null),
  })
  .nullable()
  .catch(null);

export interface BuyerTransfer {
  id: string;
  oldBuyerName: string;
  fullName: string;
  nik: string;
  phone: string;
  reason: string;
  feeAmount: number;
  hasFeeProof: boolean;
  status: "menunggu" | "disetujui" | "ditolak";
  decisionNote: string | null;
  createdAt: string;
  oldSprNumber: string | null;
  hasOldSpr: boolean;
  oldPpjbNumber: string | null;
  hasOldPpjb: boolean;
}

export async function listBuyerTransfers(dealId: string): Promise<BuyerTransfer[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("buyer_transfer_requests")
    .select(
      "id, old_buyer, full_name, nik, phone, reason, fee_amount, fee_proof_path, status, decision_note, created_at, old_documents",
    )
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat alih nama: ${error.message}`);
  return data.map((row) => {
    const old = oldDocumentsSchema.parse(row.old_documents);
    const oldBuyer = z.object({ full_name: z.string() }).safeParse(row.old_buyer);
    return {
      id: row.id,
      oldBuyerName: oldBuyer.success ? oldBuyer.data.full_name : "-",
      fullName: row.full_name,
      nik: row.nik,
      phone: row.phone,
      reason: row.reason,
      feeAmount: row.fee_amount,
      hasFeeProof: row.fee_proof_path !== null,
      status: row.status,
      decisionNote: row.decision_note,
      createdAt: row.created_at,
      oldSprNumber: old?.spr_number ?? null,
      hasOldSpr: Boolean(old?.spr_signed_path),
      oldPpjbNumber: old?.ppjb_number ?? null,
      hasOldPpjb: Boolean(old?.ppjb_signed_path),
    };
  });
}

export async function buyerTransferFileUrl(
  requestId: string,
  file: "biaya" | "spr" | "ppjb",
): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("buyer_transfer_requests")
    .select("fee_proof_path, old_documents")
    .eq("id", requestId)
    .maybeSingle();
  if (!data) return null;
  const old = oldDocumentsSchema.parse(data.old_documents);
  const path =
    file === "biaya"
      ? data.fee_proof_path
      : file === "spr"
        ? (old?.spr_signed_path ?? null)
        : (old?.ppjb_signed_path ?? null);
  if (!path) return null;
  const { data: signed } = await supabase.storage.from("sales-documents").createSignedUrl(path, 60);
  return signed?.signedUrl ?? null;
}

export interface BuyerTransferDetail {
  id: string;
  dealId: string;
  dealCode: string;
  unitCode: string;
  projectName: string;
  oldBuyerName: string;
  buyerName: string;
  buyerNik: string;
  buyerPhone: string;
  reason: string;
  feeAmount: number;
  hasFeeProof: boolean;
  requestedByName: string | null;
  createdAt: string;
}

export async function getBuyerTransferRequestsByIds(
  ids: readonly string[],
): Promise<BuyerTransferDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("buyer_transfer_request_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    dealId: row.deal_id,
    dealCode: row.deal_code,
    unitCode: row.unit_code,
    projectName: row.project_name,
    oldBuyerName: row.old_buyer_name,
    buyerName: row.buyer_name,
    buyerNik: row.buyer_nik,
    buyerPhone: row.buyer_phone,
    reason: row.reason,
    feeAmount: row.fee_amount,
    hasFeeProof: row.has_fee_proof,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}

export interface OfferUnit {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  price: number;
}

export async function listOfferUnits(leadId: string, userId: string): Promise<OfferUnit[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("units")
    .select("id, code, price, status, held_by, hold_lead_id, project_id, project:projects(name)")
    .in("status", ["tersedia", "hold"])
    .is("deleted_at", null)
    .not("price", "is", null)
    .order("code");
  if (error) throw new Error(`Gagal memuat unit: ${error.message}`);
  return data.flatMap((row) =>
    row.price &&
    (row.status === "tersedia" || row.hold_lead_id === leadId || row.held_by === userId)
      ? [
          {
            id: row.id,
            code: row.code,
            projectId: row.project_id,
            projectName: row.project.name,
            price: row.price,
          },
        ]
      : [],
  );
}

export interface OfferRulesData {
  bookingFee: number;
  dpMinPercent: number;
  cashKerasDays: number;
  maxCashBertahapMonths: number;
  maxInhouseMonths: number;
}

export async function getOfferRules(): Promise<OfferRulesData> {
  const supabase = await createSupabaseServerClient();
  const [{ data }, rules] = await Promise.all([
    supabase.from("unit_settings").select("booking_fee").eq("id", true).maybeSingle(),
    getPaymentRules(),
  ]);
  return { bookingFee: data?.booking_fee ?? 0, ...rules };
}

export async function listActivePromos(): Promise<Promo[]> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const promos = await listPromos();
  return promos.filter(
    (promo) => promo.isActive && promo.startsOn <= today && promo.endsOn >= today,
  );
}

const offerLinesSchema = z.array(
  z.object({
    kind: z.enum(["booking_fee", "uang_muka", "angsuran", "pelunasan", "pencairan_kpr"]),
    label: z.string(),
    amount: z.number(),
    dueDate: z.string().nullable().catch(null),
  }),
);

export interface SalesOffer {
  id: string;
  number: string;
  leadName: string;
  leadPhone: string;
  projectName: string;
  unitCode: string;
  typeName: string | null;
  landArea: number | null;
  buildingArea: number | null;
  method: PaymentMethod;
  listPrice: number;
  promoName: string | null;
  discount: number;
  finalPrice: number;
  bookingFee: number;
  downPayment: number;
  months: number | null;
  kprTenorYears: number | null;
  kprRatePercent: number | null;
  monthlyEstimate: number | null;
  lines: { kind: ScheduleKind; label: string; amount: number; dueDate: string | null }[];
  note: string | null;
  validUntil: string;
  createdAt: string;
  marketingName: string | null;
  marketingPhone: string | null;
}

export async function listOffers(leadId: string): Promise<SalesOffer[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sales_offers")
    .select(
      "id, number, payment_method, list_price, promo_name, discount, final_price, booking_fee, down_payment, months, kpr_tenor_years, kpr_rate_percent, monthly_estimate, schedule, note, valid_until, created_at, lead:leads(full_name, phone), unit:units(code, land_area, building_area, unit_type:unit_types(name)), project:projects(name), creator:profiles!sales_offers_created_by_fkey(full_name, phone)",
    )
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Gagal memuat penawaran: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    number: row.number,
    leadName: row.lead.full_name,
    leadPhone: row.lead.phone,
    projectName: row.project.name,
    unitCode: row.unit.code,
    typeName: row.unit.unit_type?.name ?? null,
    landArea: row.unit.land_area,
    buildingArea: row.unit.building_area,
    method: row.payment_method,
    listPrice: row.list_price,
    promoName: row.promo_name,
    discount: row.discount,
    finalPrice: row.final_price,
    bookingFee: row.booking_fee,
    downPayment: row.down_payment,
    months: row.months,
    kprTenorYears: row.kpr_tenor_years,
    kprRatePercent: row.kpr_rate_percent,
    monthlyEstimate: row.monthly_estimate,
    lines: offerLinesSchema.catch([]).parse(row.schedule),
    note: row.note,
    validUntil: row.valid_until,
    createdAt: row.created_at,
    marketingName: row.creator?.full_name ?? null,
    marketingPhone: row.creator?.phone ?? null,
  }));
}

export interface AnalysisStamp {
  decision: "disetujui" | "ditolak";
  signerName: string;
  signerRole: string;
  signedAt: string;
  verifyCode: string;
  note: string | null;
}

export interface ConsumerAnalysis {
  id: string;
  number: string;
  leadName: string;
  leadPhone: string;
  unitCode: string | null;
  projectName: string | null;
  price: number;
  fullName: string;
  nik: string | null;
  birthDate: string | null;
  maritalStatus: MaritalStatus;
  dependents: number;
  address: string | null;
  employmentType: EmploymentType;
  employer: string | null;
  jobTitle: string | null;
  workYears: number | null;
  monthlyIncome: number;
  spouseIncome: number;
  otherIncome: number;
  existingInstallments: number;
  livingCost: number;
  dpCapacity: number;
  kprTenorYears: number;
  kprRatePercent: number;
  totalIncome: number;
  currentRatio: number;
  maxRatio: number;
  maxInstallment: number;
  kprInstallment: number;
  kprRatio: number;
  recommendation: PaymentMethod | "belum_layak";
  reasons: string[];
  conclusion: string;
  status: "menunggu" | "disetujui" | "ditolak";
  decisionNote: string | null;
  requestedByName: string | null;
  createdAt: string;
  stamps: AnalysisStamp[];
}

const analysisEnums = z.object({
  marital: z.enum(MARITAL_STATUSES).catch("lajang"),
  employment: z.enum(EMPLOYMENT_TYPES).catch("lainnya"),
  recommendation: z.enum([...PAYMENT_METHODS, "belum_layak"]).catch("belum_layak"),
});

export async function getAnalysisRules(): Promise<AnalysisRulesData> {
  const rules = await getPaymentRules();
  return {
    maxRatioPercent: rules.analysisMaxRatio,
    dpMinPercent: rules.dpMinPercent,
    maxCashBertahapMonths: rules.maxCashBertahapMonths,
    maxInhouseMonths: rules.maxInhouseMonths,
  };
}

export interface AnalysisRulesData {
  maxRatioPercent: number;
  dpMinPercent: number;
  maxCashBertahapMonths: number;
  maxInhouseMonths: number;
}

export async function listAnalyses(leadId: string): Promise<ConsumerAnalysis[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("consumer_analyses")
    .select(
      "*, lead:leads(full_name, phone), unit:units(code, project:projects(name)), requester:profiles!consumer_analyses_requested_by_fkey(full_name)",
    )
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`Gagal memuat analisa konsumen: ${error.message}`);
  const ids = data.map((row) => row.id);
  const { data: stamps } = ids.length
    ? await supabase
        .from("approval_stamps")
        .select("doc_id, decision, signer_name, signer_role, signed_at, verify_code, note")
        .eq("doc_type", "analisa_konsumen")
        .in("doc_id", ids)
        .order("signed_at")
    : { data: [] };
  return data.map((row) => {
    const enums = analysisEnums.parse({
      marital: row.marital_status,
      employment: row.employment_type,
      recommendation: row.recommendation,
    });
    return {
      id: row.id,
      number: row.number,
      leadName: row.lead.full_name,
      leadPhone: row.lead.phone,
      unitCode: row.unit?.code ?? null,
      projectName: row.unit?.project.name ?? null,
      price: row.price,
      fullName: row.full_name,
      nik: row.nik,
      birthDate: row.birth_date,
      maritalStatus: enums.marital,
      dependents: row.dependents,
      address: row.address,
      employmentType: enums.employment,
      employer: row.employer,
      jobTitle: row.job_title,
      workYears: row.work_years,
      monthlyIncome: row.monthly_income,
      spouseIncome: row.spouse_income,
      otherIncome: row.other_income,
      existingInstallments: row.existing_installments,
      livingCost: row.living_cost,
      dpCapacity: row.dp_capacity,
      kprTenorYears: row.kpr_tenor_years,
      kprRatePercent: row.kpr_rate_percent,
      totalIncome: row.total_income,
      currentRatio: row.current_ratio,
      maxRatio: row.max_ratio,
      maxInstallment: row.max_installment,
      kprInstallment: row.kpr_installment,
      kprRatio: row.kpr_ratio,
      recommendation: enums.recommendation,
      reasons: row.reasons,
      conclusion: row.conclusion,
      status: row.status,
      decisionNote: row.decision_note,
      requestedByName: row.requester.full_name,
      createdAt: row.created_at,
      stamps: (stamps ?? [])
        .filter((stamp) => stamp.doc_id === row.id)
        .map((stamp) => ({
          decision: stamp.decision,
          signerName: stamp.signer_name,
          signerRole: stamp.signer_role,
          signedAt: stamp.signed_at,
          verifyCode: stamp.verify_code,
          note: stamp.note,
        })),
    };
  });
}

export interface AnalysisRequestDetail {
  id: string;
  number: string;
  leadId: string;
  fullName: string;
  unitCode: string | null;
  projectName: string | null;
  price: number;
  totalIncome: number;
  dpCapacity: number;
  kprInstallment: number;
  kprRatio: number;
  maxRatio: number;
  recommendation: PaymentMethod | "belum_layak";
  conclusion: string;
  requestedByName: string | null;
  createdAt: string;
}

export async function getAnalysisRequestsByIds(
  ids: readonly string[],
): Promise<AnalysisRequestDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("consumer_analysis_details", { p_ids: [...ids] });
  return (data ?? []).map((row) => ({
    id: row.id,
    number: row.number,
    leadId: row.lead_id,
    fullName: row.full_name,
    unitCode: row.unit_code,
    projectName: row.project_name,
    price: row.price,
    totalIncome: row.total_income,
    dpCapacity: row.dp_capacity,
    kprInstallment: row.kpr_installment,
    kprRatio: row.kpr_ratio,
    maxRatio: row.max_ratio,
    recommendation: analysisEnums.shape.recommendation.parse(row.recommendation),
    conclusion: row.conclusion,
    requestedByName: row.requested_by_name,
    createdAt: row.created_at,
  }));
}
