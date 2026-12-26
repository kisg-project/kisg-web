"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { CACHE_TAGS } from "@/config/cache-tags";
import { CHANGE_KIND_LABEL } from "@/config/employment-changes";
import { WARNING_LEVEL_LABEL } from "@/config/warnings";
import { safeNextPath } from "@/config/portal";
import type { Json } from "@/lib/supabase/database.types";
import {
  confirmSignature,
  openApprovalAssignees,
  signerUserAgent,
} from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { formatDateWIB, formatMonth, formatRupiah, formatTimeWIB } from "@/lib/format";
import { areaName } from "@/lib/geo/reverse-geocode";
import { ActionError, adminActionClient, authActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { retryTransient } from "@/lib/supabase/query-error";
import { enrollFace, forgetFace, verifyFace } from "../server";
import {
  clockSchema,
  decideExceptionSchema,
  correctionInstant,
  correctionSchema,
  deleteScheduleSchema,
  enrollFaceSchema,
  exceptionSchema,
  resetFaceSchema,
  flexibleLocationSchema,
  scheduleSchema,
  workReportSchema,
  workLocationSchema,
} from "../schemas/attendance";

function rpcError(error: { code?: string; message: string }): Error {
  if (error.code === "22023") return new ActionError(error.message);
  if (error.code === "42501") return new ActionError("Akun ini tidak memakai absensi.");
  return new Error(`Absensi gagal disimpan: ${error.message}`);
}

const clockResult = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    record_id: z.uuid(),
    location_id: z.uuid().nullable(),
    distance_m: z.number().nullable(),
    late_minutes: z.number(),
    early_minutes: z.number(),
    clock_at: z.string(),
    delayed: z.boolean(),
    flexible: z.boolean(),
  }),
  z.object({
    status: z.literal("di_luar_radius"),
    nearest_location_id: z.uuid(),
    distance_m: z.number(),
    radius_m: z.number(),
  }),
]);

export const clockAction = authActionClient
  .inputSchema(clockSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: faceSettings, error: faceSettingsError } = await ctx.supabase
      .from("face_settings")
      .select("required")
      .maybeSingle();
    if (faceSettingsError) {
      throw new Error(`Pengaturan wajah gagal dibaca: ${faceSettingsError.message}`);
    }
    if (faceSettings?.required ?? true) {
      let face = await verifyFace(ctx.userId, parsedInput.photoPath);
      if (face.kind === "perlu_daftar") {
        const enrolled = await enrollFace(ctx.userId, parsedInput.photoPath);
        if (enrolled.kind !== "ok") {
          return { status: "wajah_tidak_cocok" as const, reason: enrolled.kind };
        }
        face = await verifyFace(ctx.userId, parsedInput.photoPath);
      }
      if (face.kind === "perlu_daftar") return { status: "perlu_daftar_wajah" as const };
      if (face.kind !== "cocok") {
        return {
          status: "wajah_tidak_cocok" as const,
          reason: face.kind,
        };
      }
    }
    const { data, error } = await ctx.supabase.rpc("clock_attendance", {
      p_kind: parsedInput.kind,
      p_lat: parsedInput.lat,
      p_lng: parsedInput.lng,
      p_accuracy: Math.round(parsedInput.accuracy * 10) / 10,
      p_photo_path: parsedInput.photoPath,
      p_client_id: parsedInput.clientId,
      p_captured_at: parsedInput.capturedAt,
      p_liveness: parsedInput.liveness,
    });
    if (error?.code === "22023" && error.message.startsWith("Daftarkan wajah")) {
      return { status: "perlu_daftar_wajah" as const };
    }
    if (error?.code === "22023" && error.message.startsWith("Wajah belum cocok")) {
      return { status: "wajah_tidak_cocok" as const, reason: "tidak_cocok" as const };
    }
    if (error) throw rpcError(error);
    const parsed = clockResult.safeParse(data);
    if (!parsed.success) throw new Error("Respons absensi tidak dikenal.");
    const result = parsed.data;
    if (result.status === "ok" && result.flexible) {
      const recordId = result.record_id;
      const kind = parsedInput.kind;
      after(async () => {
        const area = await areaName(parsedInput.lat, parsedInput.lng);
        if (area) {
          await createSupabaseAdminClient()
            .from("attendance_records")
            .update(kind === "masuk" ? { clock_in_area: area } : { clock_out_area: area })
            .eq("id", recordId);
        }
      });
    }
    const locationId = result.status === "ok" ? result.location_id : result.nearest_location_id;
    if (!locationId) return { ...result, locationName: null };
    const { data: location } = await ctx.supabase
      .from("work_locations")
      .select("name")
      .eq("id", locationId)
      .maybeSingle();
    return { ...result, locationName: location?.name ?? null };
  });

export const requestExceptionAction = authActionClient
  .inputSchema(exceptionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_attendance_exception", {
      p_kind: parsedInput.kind,
      p_lat: parsedInput.lat,
      p_lng: parsedInput.lng,
      p_accuracy: Math.round(parsedInput.accuracy * 10) / 10,
      p_photo_path: parsedInput.photoPath,
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error);
    const admin = createSupabaseAdminClient();
    let faceMismatch = false;
    if (parsedInput.cause === "wajah_tidak_cocok") {
      const { data: check } = await admin
        .from("face_checks")
        .select("id")
        .eq("user_id", ctx.userId)
        .eq("photo_path", parsedInput.photoPath)
        .eq("purpose", "absen")
        .eq("matched", false)
        .limit(1)
        .maybeSingle();
      if (check) {
        faceMismatch = true;
        await admin
          .from("attendance_exceptions")
          .update({ cause: "wajah_tidak_cocok" })
          .eq("id", data);
      }
    }
    const [{ data: profile }, approvers] = await Promise.all([
      ctx.supabase.from("profiles").select("full_name").eq("id", ctx.userId).maybeSingle(),
      openApprovalAssignees("absen_luar_lokasi", data),
    ]);
    await notify(approvers, {
      kind: "absen_luar_lokasi_diajukan",
      title: `${profile?.full_name || "Karyawan"} mengajukan absen ${parsedInput.kind} ${faceMismatch ? "dengan wajah tidak cocok" : "di luar lokasi"}`,
      body: parsedInput.reason,
      href: "/portal/persetujuan",
      dedupeKey: `absen-luar:${data}:diajukan`,
      email: true,
    });
    return { id: data };
  });

export const saveWorkLocationAction = adminActionClient
  .inputSchema(workLocationSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const values = {
      name: input.name,
      kind: input.kind,
      project_id: input.kind === "proyek" ? (input.projectId ?? null) : null,
      lat: Number(input.lat.toFixed(6)),
      lng: Number(input.lng.toFixed(6)),
      radius_m: input.radiusM,
      is_active: input.isActive,
    };
    const result = input.id
      ? await ctx.supabase
          .from("work_locations")
          .update(values)
          .eq("id", input.id)
          .select("id")
          .single()
      : await ctx.supabase
          .from("work_locations")
          .insert({ ...values, created_by: ctx.userId })
          .select("id")
          .single();
    if (result.error) throw new Error(`Titik absensi gagal disimpan: ${result.error.message}`);
    return { id: result.data.id };
  });

export const saveScheduleAction = adminActionClient
  .inputSchema(scheduleSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const values = {
      scope: input.scope,
      work_location_id: input.scope === "lokasi" ? (input.targetId ?? null) : null,
      user_id: input.scope === "karyawan" ? (input.targetId ?? null) : null,
      role: input.scope === "role" ? (input.role ?? null) : null,
      start_time: input.startTime,
      end_time: input.endTime,
      workdays: [...new Set(input.workdays)].sort((a, b) => a - b),
      late_tolerance_min: input.lateToleranceMin,
    };
    let query = ctx.supabase.from("work_schedules").select("id").eq("scope", input.scope);
    if (values.work_location_id) query = query.eq("work_location_id", values.work_location_id);
    if (values.user_id) query = query.eq("user_id", values.user_id);
    if (values.role) query = query.eq("role", values.role);
    const { data: existing } = await query.maybeSingle();
    const result = existing
      ? await ctx.supabase.from("work_schedules").update(values).eq("id", existing.id)
      : await ctx.supabase.from("work_schedules").insert({ ...values, created_by: ctx.userId });
    if (result.error) throw new Error(`Jam kerja gagal disimpan: ${result.error.message}`);
    return { ok: true as const };
  });

export const deleteScheduleAction = adminActionClient
  .inputSchema(deleteScheduleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("work_schedules")
      .delete()
      .eq("id", parsedInput.id)
      .neq("scope", "perusahaan");
    if (error) throw new Error(`Jam kerja gagal dihapus: ${error.message}`);
    return { ok: true as const };
  });

export const submitWorkReportAction = authActionClient
  .inputSchema(workReportSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_work_report", {
      p_kind: parsedInput.kind,
      p_content: parsedInput.content,
      p_attachments: parsedInput.attachments as unknown as Json,
    });
    if (error) throw rpcError(error);
    redirect(parsedInput.kind === "rencana" ? safeNextPath(null, ctx.roles) : "/portal/absensi");
  });

const DECISION = {
  absen_luar_lokasi: {
    rpc: "decide_attendance_exception",
    label: "Absen di luar lokasi",
    key: "absen-luar",
    table: "attendance_exceptions",
  },
  koreksi_absen: {
    rpc: "decide_attendance_correction",
    label: "Koreksi jam pulang",
    key: "koreksi-absen",
    table: "attendance_corrections",
  },
  spr: {
    rpc: "decide_spr",
    label: "SPR",
    key: "spr",
    table: "spr_requests",
  },
  ppjb: {
    rpc: "decide_ppjb",
    label: "PPJB",
    key: "ppjb",
    table: "ppjb_requests",
  },
  pembatalan: {
    rpc: "decide_cancellation",
    label: "Pembatalan booking",
    key: "pembatalan",
    table: "cancellation_requests",
  },
  pindah_unit: {
    rpc: "decide_unit_transfer",
    label: "Pindah unit",
    key: "pindah-unit",
    table: "transfer_requests",
  },
  diskon: {
    rpc: "decide_discount",
    label: "Diskon harga",
    key: "diskon",
    table: "discount_requests",
  },
  alih_nama: {
    rpc: "decide_buyer_transfer",
    label: "Alih nama pembeli",
    key: "alih-nama",
    table: "buyer_transfer_requests",
  },
  analisa_konsumen: {
    rpc: "decide_consumer_analysis",
    label: "Analisa konsumen",
    key: "analisa-konsumen",
    table: "consumer_analyses",
  },
  daftar_harga: {
    rpc: "decide_price_list",
    label: "Daftar harga",
    key: "daftar-harga",
    table: "price_lists",
  },
  kontrak_kerja: {
    rpc: "decide_employment_contract",
    label: "Kontrak kerja",
    key: "kontrak-kerja",
    table: "employment_contracts",
  },
  mutasi_karyawan: {
    rpc: "decide_employment_change",
    label: "Mutasi karyawan",
    key: "mutasi",
    table: "employment_changes",
  },
  surat_peringatan: {
    rpc: "decide_warning_letter",
    label: "Surat peringatan",
    key: "sp",
    table: "warning_letters",
  },
  pelatihan: {
    rpc: "decide_training_request",
    label: "Pengajuan pelatihan",
    key: "pelatihan",
    table: "training_requests",
  },
  surat_hr: {
    rpc: "decide_hr_letter",
    label: "Surat",
    key: "surat",
    table: "hr_letters",
  },
  cuti: {
    rpc: "decide_leave_request",
    label: "Pengajuan cuti",
    key: "cuti",
    table: "leave_requests",
  },
  lembur: {
    rpc: "decide_overtime_request",
    label: "Pengajuan lembur",
    key: "lembur",
    table: "overtime_requests",
  },
  kasbon: {
    rpc: "decide_employee_loan",
    label: "Kasbon",
    key: "kasbon",
    table: "employee_loans",
  },
} as const;

export const decideExceptionAction = authActionClient
  .inputSchema(decideExceptionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const docType = parsedInput.docType;
    const spec = DECISION[docType];
    const signature = await confirmSignature(
      { userId: ctx.userId, email: ctx.email },
      parsedInput,
      { docType, docId: parsedInput.id, decision: parsedInput.decision },
    );
    const userAgent = await signerUserAgent();
    const { data, error } = await retryTransient(() =>
      createSupabaseAdminClient().rpc(spec.rpc, {
        p_actor: ctx.userId,
        p_id: parsedInput.id,
        p_decision: parsedInput.decision,
        ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
        ...(userAgent ? { p_user_agent: userAgent } : {}),
        p_method: signature.method,
        ...(signature.credentialId ? { p_credential_id: signature.credentialId } : {}),
        ...(parsedInput.lat !== undefined && parsedInput.lng !== undefined
          ? { p_lat: parsedInput.lat, p_lng: parsedInput.lng }
          : {}),
      }),
    );
    if (error) {
      if (error.code === "22023" || error.code === "42501") throw new ActionError(error.message);
      throw new Error(`Keputusan gagal disimpan: ${error.message}`);
    }
    const parsed = z
      .object({ verify_code: z.string(), final: z.boolean().default(true) })
      .safeParse(data);
    if (!parsed.success) throw new Error("Respons keputusan tidak dikenal.");
    if (!parsed.data.final) {
      const next = await openApprovalAssignees(docType, parsedInput.id);
      await notify(next, {
        kind: "persetujuan_baru",
        title: `${spec.label} menunggu persetujuan Anda`,
        body: "Langkah sebelumnya sudah disetujui.",
        href: "/portal/persetujuan",
        dedupeKey: `${spec.key}:${parsedInput.id}:langkah:${parsed.data.verify_code.slice(0, 12)}`,
        email: true,
      });
      return { verifyCode: parsed.data.verify_code, final: false };
    }
    const approved = parsedInput.decision === "disetujui";
    const verdict = approved ? "disetujui" : "ditolak";
    if (docType === "spr") {
      const { data: request } = await createSupabaseAdminClient()
        .from("spr_requests")
        .select("requested_by, deal:deals(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "spr_diputuskan",
          title: `SPR ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Cetak SPR dan minta tanda tangan pembeli."
              : "Perbaiki data lalu ajukan lagi."),
          href: "/portal/crm/booking",
          dedupeKey: `spr:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "ppjb") {
      const { data: request } = await createSupabaseAdminClient()
        .from("ppjb_requests")
        .select("requested_by, deal:deals(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "ppjb_diputuskan",
          title: `PPJB ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Cetak PPJB dan minta tanda tangan pembeli."
              : "Periksa data lalu ajukan lagi."),
          href: "/portal/crm/booking",
          dedupeKey: `ppjb:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "daftar_harga") {
      const { data: list } = await createSupabaseAdminClient()
        .from("price_lists")
        .select("submitted_by, name, version, status")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (list?.status === "berlaku") updateTag(CACHE_TAGS.projects);
      if (list?.submitted_by) {
        await notify([list.submitted_by], {
          kind: "daftar_harga_diputuskan",
          title: `Daftar harga versi ${String(list.version)} ${verdict}`,
          body:
            parsedInput.note ??
            (!approved
              ? "Perbaiki daftar harga lalu ajukan lagi."
              : list.status === "berlaku"
                ? "Harga unit tersedia sudah diperbarui."
                : "Harga baru berlaku sesuai tanggal mulai."),
          href: "/portal/crm/daftar-harga",
          dedupeKey: `daftar-harga:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "kontrak_kerja") {
      const { data: contract } = await createSupabaseAdminClient()
        .from("employment_contracts")
        .select("number, user_id, submitted_by")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (contract && approved) {
        await notify([contract.user_id], {
          kind: "kontrak_kerja_tanda_tangan",
          title: `Kontrak kerja ${contract.number} menunggu tanda tangan Anda`,
          body: "Baca isinya, lalu tanda tangani di Akun saya.",
          href: "/portal/akun#kontrak",
          dedupeKey: `kontrak-kerja:${parsedInput.id}:tanda-tangan`,
          email: true,
        });
      }
      if (contract?.submitted_by && contract.submitted_by !== ctx.userId) {
        await notify([contract.submitted_by], {
          kind: "kontrak_kerja_diputuskan",
          title: `Kontrak kerja ${contract.number} ${verdict}`,
          body:
            parsedInput.note ??
            (approved ? "Menunggu tanda tangan karyawan." : "Perbaiki kontrak lalu ajukan lagi."),
          href: `/portal/kontrak?kontrak=${parsedInput.id}`,
          dedupeKey: `kontrak-kerja:${parsedInput.id}:diputuskan:${parsed.data.verify_code.slice(0, 12)}`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "surat_peringatan") {
      const { data: letter } = await createSupabaseAdminClient()
        .from("warning_letters")
        .select("number, level, user_id, submitted_by, status")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (letter?.status === "terbit") {
        await notify([letter.user_id], {
          kind: "sp_terbit",
          title: `${WARNING_LEVEL_LABEL[letter.level]} ${letter.number} untuk Anda`,
          body: "Baca isinya, lalu tanda tangani tanda terima di Akun saya.",
          href: "/portal/akun#sp",
          dedupeKey: `sp:${parsedInput.id}:terbit`,
          email: true,
        });
      }
      if (letter?.submitted_by && letter.submitted_by !== ctx.userId) {
        await notify([letter.submitted_by], {
          kind: "sp_diputuskan",
          title: `${WARNING_LEVEL_LABEL[letter.level]} ${letter.number} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Surat sudah terbit dan menunggu tanda tangan karyawan."
              : "Perbaiki pengajuan lalu ajukan lagi."),
          href: `/portal/surat-peringatan?sp=${parsedInput.id}`,
          dedupeKey: `sp:${parsedInput.id}:diputuskan:${parsed.data.verify_code.slice(0, 12)}`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "pelatihan") {
      const { data: request } = await createSupabaseAdminClient()
        .from("training_requests")
        .select("number, title, user_id, program_id")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.user_id], {
          kind: "pelatihan_diputuskan",
          title: `Pengajuan pelatihan ${request.number} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? `${request.title} masuk jadwal pelatihan Anda.`
              : "Ajukan lagi kalau perlu."),
          href: request.program_id
            ? `/portal/pelatihan?pelatihan=${request.program_id}`
            : "/portal/pelatihan",
          dedupeKey: `pelatihan:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "surat_hr") {
      const { data: letter } = await createSupabaseAdminClient()
        .from("hr_letters")
        .select("number, type_name, user_id, requested_by, reviewed_by")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (letter) {
        const recipients = approved
          ? [letter.user_id, letter.requested_by]
          : letter.reviewed_by
            ? [letter.reviewed_by]
            : [];
        await notify(
          [...new Set(recipients)].filter((person) => person !== ctx.userId),
          {
            kind: "surat_hr_diputuskan",
            title: approved
              ? `${letter.type_name} ${letter.number} terbit`
              : `${letter.type_name} ${letter.number} dikembalikan`,
            body:
              parsedInput.note ??
              (approved ? "PDF surat sudah bisa diunduh." : "Perbaiki isi surat lalu ajukan lagi."),
            href: `/portal/surat?surat=${parsedInput.id}`,
            dedupeKey: `surat:${parsedInput.id}:diputuskan:${parsed.data.verify_code.slice(0, 12)}`,
            email: true,
          },
        );
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "cuti") {
      const { data: request } = await createSupabaseAdminClient()
        .from("leave_requests")
        .select("number, type_name, user_id, requested_by, starts_on, ends_on")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify(
          [...new Set([request.user_id, request.requested_by])].filter(
            (person) => person !== ctx.userId,
          ),
          {
            kind: "cuti_diputuskan",
            title: `${request.type_name} ${request.number} ${verdict}`,
            body:
              parsedInput.note ??
              (request.starts_on === request.ends_on
                ? formatDateWIB(request.starts_on)
                : `${formatDateWIB(request.starts_on)} sampai ${formatDateWIB(request.ends_on)}`),
            href: `/portal/cuti?cuti=${parsedInput.id}`,
            dedupeKey: `cuti:${parsedInput.id}:diputuskan`,
            email: true,
          },
        );
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "lembur") {
      const { data: request } = await createSupabaseAdminClient()
        .from("overtime_requests")
        .select("number, user_id, requested_by, work_date, starts_at, ends_at")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify(
          [...new Set([request.user_id, request.requested_by])].filter(
            (person) => person !== ctx.userId,
          ),
          {
            kind: "lembur_diputuskan",
            title: `Lembur ${request.number} ${verdict}`,
            body:
              parsedInput.note ??
              `${formatDateWIB(request.work_date)}, ${formatTimeWIB(request.starts_at)} sampai ${formatTimeWIB(request.ends_at)}`,
            href: `/portal/lembur?lembur=${parsedInput.id}`,
            dedupeKey: `lembur:${parsedInput.id}:diputuskan`,
            email: true,
          },
        );
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "kasbon") {
      const { data: loan } = await createSupabaseAdminClient()
        .from("employee_loans")
        .select("number, user_id, requested_by, installment, start_month")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (loan) {
        await notify(
          [...new Set([loan.user_id, loan.requested_by])].filter((person) => person !== ctx.userId),
          {
            kind: "kasbon_diputuskan",
            title: `Kasbon ${loan.number} ${verdict}`,
            body:
              parsedInput.note ??
              (approved
                ? `Dipotong ${formatRupiah(loan.installment)} per bulan mulai gaji ${formatMonth(loan.start_month)}.`
                : "Kasbon tidak dipotong dari gaji."),
            href: "/portal/notifikasi",
            dedupeKey: `kasbon:${parsedInput.id}:diputuskan`,
            email: true,
          },
        );
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "mutasi_karyawan") {
      const { data: change } = await createSupabaseAdminClient()
        .from("employment_changes")
        .select("number, kind, user_id, submitted_by, status, effective_on")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (change && approved) {
        const label = `Surat keputusan ${CHANGE_KIND_LABEL[change.kind].toLowerCase()} ${change.number}`;
        await notify([change.user_id], {
          kind: "mutasi_berlaku",
          title:
            change.status === "berlaku"
              ? `${label} berlaku hari ini`
              : `${label} berlaku mulai ${formatDateWIB(change.effective_on)}`,
          body: "Lihat dan unduh surat keputusannya di Akun saya.",
          href: "/portal/akun#mutasi",
          dedupeKey: `mutasi:${parsedInput.id}:disetujui`,
          email: true,
        });
      }
      if (change?.submitted_by && change.submitted_by !== ctx.userId) {
        await notify([change.submitted_by], {
          kind: "mutasi_diputuskan",
          title: `${CHANGE_KIND_LABEL[change.kind]} ${change.number} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? change.status === "berlaku"
                ? "Perubahan sudah diterapkan."
                : "Perubahan diterapkan otomatis pada tanggal berlaku."
              : "Perbaiki pengajuan lalu ajukan lagi."),
          href: `/portal/mutasi?mutasi=${parsedInput.id}`,
          dedupeKey: `mutasi:${parsedInput.id}:diputuskan:${parsed.data.verify_code.slice(0, 12)}`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "diskon") {
      const { data: request } = await createSupabaseAdminClient()
        .from("discount_requests")
        .select("requested_by, deal_id, deal:deals(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "diskon_diputuskan",
          title: `Diskon ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ?? (approved ? "Harga jual sudah diperbarui." : "Harga jual tetap."),
          href: `/portal/crm/booking/${request.deal_id}`,
          dedupeKey: `diskon:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "analisa_konsumen") {
      const { data: request } = await createSupabaseAdminClient()
        .from("consumer_analyses")
        .select("requested_by, lead_id, number")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "analisa_konsumen_diputuskan",
          title: `Analisa konsumen ${request.number} ${verdict}`,
          body:
            parsedInput.note ??
            (approved ? "Lanjutkan penawaran sesuai skema." : "Perbaiki analisa lalu ajukan lagi."),
          href: `/portal/crm/${request.lead_id}`,
          dedupeKey: `analisa-konsumen:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "alih_nama") {
      const { data: request } = await createSupabaseAdminClient()
        .from("buyer_transfer_requests")
        .select("requested_by, deal_id, deal:deals(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "alih_nama_diputuskan",
          title: `Alih nama ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Ajukan SPR baru atas nama pembeli baru."
              : "Pembeli tetap atas nama lama."),
          href: `/portal/crm/booking/${request.deal_id}`,
          dedupeKey: `alih-nama:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "pindah_unit") {
      const { data: request } = await createSupabaseAdminClient()
        .from("transfer_requests")
        .select("requested_by, new_deal_id, deal:deals!transfer_requests_deal_id_fkey(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "pindah_unit_diputuskan",
          title: `Pindah unit ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Booking baru dibuat. Buat ulang SPR untuk unit baru."
              : "Booking tetap di unit lama."),
          href: request.new_deal_id
            ? `/portal/crm/booking/${request.new_deal_id}`
            : "/portal/crm/booking",
          dedupeKey: `pindah-unit:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "pembatalan") {
      const { data: request } = await createSupabaseAdminClient()
        .from("cancellation_requests")
        .select("requested_by, deal:deals(code)")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.requested_by], {
          kind: "pembatalan_diputuskan",
          title: `Pembatalan ${request.deal.code} ${verdict}`,
          body:
            parsedInput.note ??
            (approved
              ? "Unit kembali tersedia. Keuangan memproses refund."
              : "Booking tetap berjalan."),
          href: "/portal/crm/booking",
          dedupeKey: `pembatalan:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    if (docType === "koreksi_absen") {
      const { data: request } = await createSupabaseAdminClient()
        .from("attendance_corrections")
        .select("user_id, work_date")
        .eq("id", parsedInput.id)
        .maybeSingle();
      if (request) {
        await notify([request.user_id], {
          kind: "koreksi_absen_diputuskan",
          title: `Koreksi jam pulang ${verdict}`,
          body: parsedInput.note ?? `Tanggal ${formatDateWIB(request.work_date)}.`,
          href: "/portal/absensi",
          dedupeKey: `koreksi-absen:${parsedInput.id}:diputuskan`,
          email: true,
        });
      }
      return { verifyCode: parsed.data.verify_code, final: true };
    }
    const { data: request } = await createSupabaseAdminClient()
      .from("attendance_exceptions")
      .select("user_id, kind, work_date")
      .eq("id", parsedInput.id)
      .maybeSingle();
    if (request) {
      await notify([request.user_id], {
        kind: "absen_luar_lokasi_diputuskan",
        title: `Absen ${request.kind} di luar lokasi ${verdict}`,
        body: parsedInput.note ?? `Tanggal ${formatDateWIB(request.work_date)}.`,
        href: "/portal/absensi",
        dedupeKey: `absen-luar:${parsedInput.id}:diputuskan`,
        email: true,
      });
    }
    return { verifyCode: parsed.data.verify_code, final: true };
  });

export const requestCorrectionAction = authActionClient
  .inputSchema(correctionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_clock_out_correction", {
      p_record: parsedInput.recordId,
      p_clock_out_at: correctionInstant(parsedInput.workDate, parsedInput.clockOutTime),
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error);
    const [{ data: profile }, approvers] = await Promise.all([
      ctx.supabase.from("profiles").select("full_name").eq("id", ctx.userId).maybeSingle(),
      openApprovalAssignees("koreksi_absen", data),
    ]);
    await notify(approvers, {
      kind: "koreksi_absen_diajukan",
      title: `${profile?.full_name || "Karyawan"} mengajukan koreksi jam pulang`,
      body: `${formatDateWIB(parsedInput.workDate)}, pulang ${parsedInput.clockOutTime}. ${parsedInput.reason}`,
      href: "/portal/persetujuan",
      dedupeKey: `koreksi-absen:${data}:diajukan`,
      email: true,
    });
    return { id: data };
  });

export const setFlexibleLocationAction = adminActionClient
  .inputSchema(flexibleLocationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.from("attendance_user_settings").upsert(
      {
        user_id: parsedInput.userId,
        flexible_location: parsedInput.flexible,
        updated_at: new Date().toISOString(),
        updated_by: ctx.userId,
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(`Lokasi fleksibel gagal disimpan: ${error.message}`);
    return { flexible: parsedInput.flexible };
  });

export const enrollFaceAction = authActionClient
  .inputSchema(enrollFaceSchema)
  .action(async ({ parsedInput, ctx }) => {
    const result = await enrollFace(ctx.userId, parsedInput.photoPath);
    if (result.kind === "tidak_ada_wajah") {
      throw new ActionError(
        "Wajah tidak terlihat jelas. Ulangi di tempat terang dan menghadap kamera.",
      );
    }
    if (result.kind === "banyak_wajah") {
      throw new ActionError("Terlihat lebih dari satu wajah. Ulangi sendirian di depan kamera.");
    }
    if (result.kind === "wajah_terdaftar") {
      throw new ActionError("Wajah ini sudah terdaftar di akun lain. Hubungi owner.");
    }
    return { enrolled: true };
  });

export const resetFaceAction = adminActionClient
  .inputSchema(resetFaceSchema)
  .action(async ({ parsedInput }) => {
    await forgetFace(parsedInput.userId);
    return { reset: true };
  });
