"use server";

import { updateTag } from "next/cache";
import { CACHE_TAGS } from "@/config/cache-tags";
import { UNIT_MANAGER_ROLES } from "@/config/units";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  holdUnitSchema,
  releaseHoldSchema,
  unitCode,
  unitSchema,
  unitSettingsSchema,
  unitSiteplanSchema,
} from "./schemas";

const salesClient = roleActionClient(["owner", "admin", "marketing_manager", "marketing"]);
const managerClient = roleActionClient(UNIT_MANAGER_ROLES);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

export const holdUnitAction = salesClient
  .inputSchema(holdUnitSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("hold_unit", {
      p_unit: parsedInput.unitId,
      ...(parsedInput.leadId ? { p_lead: parsedInput.leadId } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw rpcError(error, "Hold unit gagal");
    return { until: data };
  });

export const releaseHoldAction = salesClient
  .inputSchema(releaseHoldSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("release_unit_hold", { p_unit: parsedInput.unitId });
    if (error) throw rpcError(error, "Hold gagal dilepas");
    return { released: true };
  });

export const saveUnitAction = managerClient
  .inputSchema(unitSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = {
      project_id: parsedInput.projectId,
      unit_type_id: parsedInput.unitTypeId,
      cluster: parsedInput.cluster ?? null,
      block: parsedInput.block.toUpperCase(),
      number: parsedInput.number.toUpperCase(),
      code: unitCode(parsedInput.block, parsedInput.number),
      land_area: parsedInput.landArea,
      building_area: parsedInput.buildingArea,
      excess_land_area: parsedInput.excessLandArea,
      position: parsedInput.position,
      is_corner: parsedInput.position === "hook",
      facing: parsedInput.facing ?? null,
      price: parsedInput.price,
    };
    const admin = createSupabaseAdminClient();
    const result = parsedInput.id
      ? await admin
          .from("units")
          .update(values)
          .eq("id", parsedInput.id)
          .is("deleted_at", null)
          .select("id")
          .single()
      : await admin
          .from("units")
          .insert({ ...values, created_by: ctx.userId })
          .select("id")
          .single();
    if (result.error) {
      if (result.error.code === "23505")
        throw new ActionError("Kode unit ini sudah dipakai di proyek yang sama.");
      throw new Error(`Unit gagal disimpan: ${result.error.message}`);
    }
    return { id: result.data.id };
  });

export const saveUnitSettingsAction = roleActionClient(["owner", "admin"])
  .inputSchema(unitSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await createSupabaseAdminClient()
      .from("unit_settings")
      .update({
        hold_hours: parsedInput.holdHours,
        max_holds_per_person: parsedInput.maxHoldsPerPerson,
        booking_fee: parsedInput.bookingFee,
        booking_proof_hours: parsedInput.bookingProofHours,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Pengaturan hold gagal disimpan: ${error.message}`);
    return { saved: true };
  });

export const setUnitSiteplanAction = managerClient
  .inputSchema(unitSiteplanSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_unit_siteplan", {
      p_unit: parsedInput.unitId,
      p_points: parsedInput.points,
    });
    if (error) throw rpcError(error, "Kavling gagal ditandai");
    updateTag(CACHE_TAGS.siteplan);
    return { saved: true };
  });
