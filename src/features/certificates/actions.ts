"use server";

import { z } from "zod";
import { CERTIFICATE_MANAGE_ROLES } from "@/config/certificates";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import {
  certificateTypeIdSchema,
  certificateTypeSchema,
  positionCertificatesSchema,
} from "./schemas";

const managerAction = roleActionClient(CERTIFICATE_MANAGE_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

export const saveCertificateTypeAction = managerAction
  .inputSchema(certificateTypeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_certificate_type", {
      p_name: parsedInput.name,
      p_issuer: parsedInput.issuer,
      p_description: parsedInput.description,
      ...(parsedInput.validMonths === null ? {} : { p_valid_months: parsedInput.validMonths }),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Jenis sertifikat gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const removeCertificateTypeAction = managerAction
  .inputSchema(certificateTypeIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_certificate_type", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Jenis sertifikat gagal dihapus");
    return { id: parsedInput.id };
  });

export const setPositionCertificatesAction = managerAction
  .inputSchema(positionCertificatesSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_position_certificates", {
      p_position: parsedInput.positionId,
      p_types: parsedInput.typeIds,
    });
    if (error) throw writeError(error, "Sertifikat wajib gagal disimpan");
    return { positionId: parsedInput.positionId };
  });
