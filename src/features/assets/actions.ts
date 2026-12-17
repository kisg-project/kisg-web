"use server";

import { after } from "next/server";
import { z } from "zod";
import { ASSET_ROLES } from "@/config/assets";
import { notify } from "@/features/notifications/server";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { getDepreciationSchedule } from "./queries";
import {
  acknowledgeAssetSchema,
  assetIdSchema,
  assetSchema,
  assignAssetSchema,
  disposeAssetSchema,
  repairAssetSchema,
  returnAssetSchema,
} from "./schemas";

const savedSchema = z.object({ id: z.uuid(), code: z.string() });
const assignedSchema = z.object({ id: z.uuid(), number: z.string() });

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501") return new ActionError("Anda tidak punya akses ke aset.");
  if (error.code === "22023") return new ActionError(error.message);
  if (error.code === "23505")
    return new ActionError("Data aset bentrok dengan aset lain. Muat ulang halaman.");
  if (error.code === "23514")
    return new ActionError("Data aset tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

const assetAction = roleActionClient(ASSET_ROLES);

export const saveAssetAction = assetAction
  .inputSchema(assetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_asset", {
      p_id: input.id ?? undefined,
      p_name: input.name,
      p_category: input.category,
      p_brand: input.brand ?? undefined,
      p_model: input.model ?? undefined,
      p_serial_number: input.serialNumber ?? undefined,
      p_plate_number: input.plateNumber ?? undefined,
      p_purchase_date: input.purchaseDate,
      p_purchase_price: input.purchasePrice,
      p_useful_life_months: input.usefulLifeMonths,
      p_residual_value: input.residualValue,
      p_location: input.location ?? undefined,
      p_condition: input.condition,
      p_notes: input.notes ?? undefined,
      p_photo_path: input.photoPath ?? undefined,
    });
    if (error) throw writeError(error, "Aset gagal disimpan");
    return savedSchema.parse(data);
  });

export const assignAssetAction = assetAction
  .inputSchema(assignAssetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("assign_asset", {
      p_asset: input.assetId,
      p_user: input.userId,
      p_condition: input.condition,
      p_note: input.note ?? undefined,
    });
    if (error) throw writeError(error, "Aset gagal diserahkan");
    const saved = assignedSchema.parse(data);
    const { data: asset } = await ctx.supabase
      .from("assets")
      .select("code, name")
      .eq("id", input.assetId)
      .maybeSingle();
    after(async () => {
      await notify([input.userId], {
        kind: "aset_diserahkan",
        title: "Konfirmasi terima aset",
        body: asset ? `${asset.code} ${asset.name}` : saved.number,
        href: "/portal/akun#aset",
        dedupeKey: `aset:${saved.id}`,
      });
    });
    return saved;
  });

export const acknowledgeAssetAction = authActionClient
  .inputSchema(acknowledgeAssetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { error } = await ctx.supabase.rpc("acknowledge_asset", {
      p_assignment: input.assignmentId,
    });
    if (error) throw writeError(error, "Konfirmasi aset gagal");
    return { ok: true };
  });

export const returnAssetAction = assetAction
  .inputSchema(returnAssetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { error } = await ctx.supabase.rpc("return_asset", {
      p_assignment: input.assignmentId,
      p_condition: input.condition,
      p_note: input.note ?? undefined,
    });
    if (error) throw writeError(error, "Aset gagal diterima kembali");
    return { ok: true };
  });

export const repairAssetAction = assetAction
  .inputSchema(repairAssetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_asset_repair", {
      p_asset: input.assetId,
      p_in_repair: input.inRepair,
      p_note: input.note ?? undefined,
    });
    if (error) throw writeError(error, "Status perbaikan gagal disimpan");
    return { ok: true };
  });

export const disposeAssetAction = assetAction
  .inputSchema(disposeAssetSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { error } = await ctx.supabase.rpc("dispose_asset", {
      p_asset: input.assetId,
      p_kind: input.kind,
      p_on: input.disposedOn,
      p_value: input.value ?? undefined,
      p_note: input.note,
    });
    if (error) throw writeError(error, "Aset gagal dilepas");
    return { ok: true };
  });

export const deleteAssetAction = assetAction
  .inputSchema(assetIdSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_asset", { p_asset: input.assetId });
    if (error) throw writeError(error, "Aset gagal dihapus");
    return { ok: true };
  });

export const assetScheduleAction = assetAction
  .inputSchema(assetIdSchema)
  .action(async ({ parsedInput: input }) => getDepreciationSchedule(input.assetId));
