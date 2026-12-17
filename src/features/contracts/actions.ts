"use server";

import { z } from "zod";
import { CONTRACT_MANAGE_ROLES, CONTRACT_TEMPLATE_ROLES } from "@/config/contracts";
import {
  confirmSignature,
  openApprovalAssignees,
  signerUserAgent,
} from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  cancelContractSchema,
  contractIdSchema,
  contractSchema,
  contractTemplateSchema,
  declineContractSchema,
  sealContractSchema,
  signContractSchema,
} from "./schemas";

const managerAction = roleActionClient(CONTRACT_MANAGE_ROLES);
const templateAction = roleActionClient(CONTRACT_TEMPLATE_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data kontrak tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function contractHeader(id: string) {
  const { data } = await createSupabaseAdminClient()
    .from("employment_contracts")
    .select("number, user_id, submitted_by, created_by")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export const saveContractTemplateAction = templateAction
  .inputSchema(contractTemplateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_contract_template", {
      p_status: parsedInput.status,
      p_title: parsedInput.title,
      p_clauses: parsedInput.clauses,
    });
    if (error) throw writeError(error, "Template kontrak gagal disimpan");
    return { ok: true as const };
  });

export const saveContractAction = managerAction
  .inputSchema(contractSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_employment_contract", {
      p_user: parsedInput.userId,
      p_status: parsedInput.status,
      p_position: parsedInput.positionName,
      p_starts_on: parsedInput.startsOn,
      p_base_salary: parsedInput.baseSalary,
      p_allowance: parsedInput.allowance,
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
      ...(parsedInput.workLocation ? { p_location: parsedInput.workLocation } : {}),
      ...(parsedInput.endsOn && parsedInput.status !== "tetap"
        ? { p_ends_on: parsedInput.endsOn }
        : {}),
      ...(parsedInput.extraTerms ? { p_extra_terms: parsedInput.extraTerms } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Kontrak gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const submitContractAction = managerAction
  .inputSchema(contractIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_employment_contract", {
      p_id: parsedInput.id,
    });
    if (error) throw writeError(error, "Kontrak gagal diajukan");
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("kontrak_kerja", parsedInput.id),
      contractHeader(parsedInput.id),
    ]);
    await notify(
      assignees.filter((id) => id !== ctx.userId),
      {
        kind: "persetujuan_baru",
        title: `Kontrak kerja ${header?.number ?? ""} menunggu persetujuan Anda`,
        body: "Periksa isi kontrak sebelum ditandatangani karyawan.",
        href: "/portal/persetujuan",
        dedupeKey: `kontrak-kerja:${parsedInput.id}:diajukan:${new Date().toISOString().slice(0, 16)}`,
        email: true,
      },
    );
    return { ok: true as const };
  });

export const cancelContractAction = managerAction
  .inputSchema(cancelContractSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_employment_contract", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Kontrak gagal dibatalkan");
    return { ok: true as const };
  });

export const declineContractAction = authActionClient
  .inputSchema(declineContractSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("decline_employment_contract", {
      p_id: parsedInput.id,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Catatan gagal dikirim");
    const header = await contractHeader(parsedInput.id);
    const owner = header?.submitted_by ?? header?.created_by;
    if (owner) {
      await notify([owner], {
        kind: "kontrak_kerja_diputuskan",
        title: `Kontrak ${header?.number ?? ""} perlu diperbaiki`,
        body: parsedInput.note,
        href: `/portal/kontrak?kontrak=${parsedInput.id}`,
        dedupeKey: `kontrak-kerja:${parsedInput.id}:ditolak-karyawan:${new Date().toISOString().slice(0, 16)}`,
        email: true,
      });
    }
    return { ok: true as const };
  });

export const signContractAction = authActionClient
  .inputSchema(signContractSchema)
  .action(async ({ parsedInput, ctx }) => {
    const signature = await confirmSignature(
      { userId: ctx.userId, email: ctx.email },
      parsedInput,
      { docType: "kontrak_kerja", docId: parsedInput.id, decision: "disetujui" },
    );
    const userAgent = await signerUserAgent();
    const { error } = await createSupabaseAdminClient().rpc("sign_employment_contract", {
      p_actor: ctx.userId,
      p_id: parsedInput.id,
      p_method: signature.method,
      ...(userAgent ? { p_user_agent: userAgent } : {}),
      ...(signature.credentialId ? { p_credential_id: signature.credentialId } : {}),
      ...(parsedInput.lat !== undefined && parsedInput.lng !== undefined
        ? { p_lat: parsedInput.lat, p_lng: parsedInput.lng }
        : {}),
    });
    if (error) throw writeError(error, "Tanda tangan gagal disimpan");
    const header = await contractHeader(parsedInput.id);
    const owner = header?.submitted_by ?? header?.created_by;
    if (owner) {
      await notify([owner], {
        kind: "kontrak_kerja_ditandatangani",
        title: `Kontrak ${header?.number ?? ""} sudah ditandatangani karyawan`,
        body: "Cetak, tempel meterai, lalu unggah hasil pindainya.",
        href: `/portal/kontrak?kontrak=${parsedInput.id}`,
        dedupeKey: `kontrak-kerja:${parsedInput.id}:ditandatangani`,
        email: true,
      });
    }
    return { ok: true as const };
  });

const sealResult = z.enum(["terjadwal", "berlaku"]);

export const sealContractAction = managerAction
  .inputSchema(sealContractSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("seal_employment_contract", {
      p_id: parsedInput.id,
      p_path: parsedInput.path,
      p_mime: "application/pdf",
      p_size: parsedInput.size,
      p_meterai_serial: parsedInput.meteraiSerial,
    });
    if (error) throw writeError(error, "Kontrak bermeterai gagal disimpan");
    const status = sealResult.parse(data);
    const header = await contractHeader(parsedInput.id);
    if (header) {
      await notify([header.user_id], {
        kind: "kontrak_kerja_ditandatangani",
        title:
          status === "berlaku"
            ? `Kontrak ${header.number} berlaku`
            : `Kontrak ${header.number} sudah lengkap`,
        body: "Salinan kontrak bermeterai ada di Akun saya.",
        href: "/portal/akun#kontrak",
        dedupeKey: `kontrak-kerja:${parsedInput.id}:bermeterai`,
        email: true,
      });
    }
    return { status };
  });
