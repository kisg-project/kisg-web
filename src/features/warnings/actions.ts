"use server";

import { z } from "zod";
import { WARNING_LEVEL_LABEL, WARNING_MANAGE_ROLES, WARNING_ROLES } from "@/config/warnings";
import {
  confirmSignature,
  openApprovalAssignees,
  signerUserAgent,
} from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  cancelWarningSchema,
  refuseWarningSchema,
  revokeWarningSchema,
  signWarningSchema,
  warningIdSchema,
  warningSchema,
} from "./schemas";

const writerAction = roleActionClient(WARNING_ROLES);
const hrAction = roleActionClient(WARNING_MANAGE_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data surat peringatan tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function letterHeader(id: string) {
  const { data } = await createSupabaseAdminClient()
    .from("warning_letters")
    .select("number, level, user_id, submitted_by, created_by")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export const saveWarningAction = writerAction
  .inputSchema(warningSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_warning_letter", {
      p_user: parsedInput.userId,
      p_level: parsedInput.level,
      p_violation: parsedInput.violation,
      p_chronology: parsedInput.chronology,
      p_incident_on: parsedInput.incidentOn,
      p_evidence: parsedInput.evidence,
      p_keep: parsedInput.keep,
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Surat peringatan gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const submitWarningAction = writerAction
  .inputSchema(warningIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_warning_letter", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Surat peringatan gagal diajukan");
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("surat_peringatan", parsedInput.id),
      letterHeader(parsedInput.id),
    ]);
    await notify(
      assignees.filter((id) => id !== ctx.userId),
      {
        kind: "persetujuan_baru",
        title: `${header ? WARNING_LEVEL_LABEL[header.level] : "Surat peringatan"} ${header?.number ?? ""} menunggu persetujuan Anda`,
        body: "Periksa pelanggaran, kronologi, dan buktinya.",
        href: "/portal/persetujuan",
        dedupeKey: `sp:${parsedInput.id}:diajukan:${new Date().toISOString().slice(0, 16)}`,
        email: true,
      },
    );
    return { ok: true as const };
  });

export const cancelWarningAction = writerAction
  .inputSchema(cancelWarningSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_warning_letter", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Surat peringatan gagal dibatalkan");
    return { ok: true as const };
  });

export const revokeWarningAction = hrAction
  .inputSchema(revokeWarningSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("revoke_warning_letter", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Surat peringatan gagal dicabut");
    const header = await letterHeader(parsedInput.id);
    if (header) {
      await notify([header.user_id], {
        kind: "sp_diputuskan",
        title: `${WARNING_LEVEL_LABEL[header.level]} ${header.number} dicabut`,
        body: parsedInput.note,
        href: "/portal/akun#sp",
        dedupeKey: `sp:${parsedInput.id}:dicabut`,
        email: true,
      });
    }
    return { ok: true as const };
  });

export const refuseWarningAction = hrAction
  .inputSchema(refuseWarningSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("refuse_warning_letter", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Penolakan gagal dicatat");
    return { ok: true as const };
  });

export const signWarningAction = authActionClient
  .inputSchema(signWarningSchema)
  .action(async ({ parsedInput, ctx }) => {
    const signature = await confirmSignature(
      { userId: ctx.userId, email: ctx.email },
      parsedInput,
      { docType: "surat_peringatan", docId: parsedInput.id, decision: "disetujui" },
    );
    const userAgent = await signerUserAgent();
    const { error } = await createSupabaseAdminClient().rpc("sign_warning_letter", {
      p_actor: ctx.userId,
      p_id: parsedInput.id,
      p_method: signature.method,
      ...(parsedInput.reply ? { p_response: parsedInput.reply } : {}),
      ...(userAgent ? { p_user_agent: userAgent } : {}),
      ...(signature.credentialId ? { p_credential_id: signature.credentialId } : {}),
      ...(parsedInput.lat !== undefined && parsedInput.lng !== undefined
        ? { p_lat: parsedInput.lat, p_lng: parsedInput.lng }
        : {}),
    });
    if (error) throw writeError(error, "Tanda terima gagal disimpan");
    const header = await letterHeader(parsedInput.id);
    const owner = header?.submitted_by ?? header?.created_by;
    if (header && owner) {
      await notify([owner], {
        kind: "sp_diterima",
        title: `${WARNING_LEVEL_LABEL[header.level]} ${header.number} sudah diterima karyawan`,
        body: parsedInput.reply ?? "Karyawan menandatangani tanda terima tanpa tanggapan.",
        href: `/portal/surat-peringatan?sp=${parsedInput.id}`,
        dedupeKey: `sp:${parsedInput.id}:diterima`,
        email: true,
      });
    }
    return { ok: true as const };
  });
