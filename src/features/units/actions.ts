"use server";

import { updateTag } from "next/cache";
import { CACHE_TAGS } from "@/config/cache-tags";
import { UNIT_MANAGER_ROLES } from "@/config/units";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { slugify } from "@/lib/utils/slug";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  holdUnitSchema,
  releaseHoldSchema,
  removeUnitTypeSchema,
  unitCode,
  unitSchema,
  unitSettingsSchema,
  unitSiteplanSchema,
  unitTypeSchema,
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

export const saveUnitTypeAction = managerClient
  .inputSchema(unitTypeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const admin = createSupabaseAdminClient();
    const values = {
      name: parsedInput.name,
      land_area: parsedInput.landArea,
      building_area: parsedInput.buildingArea,
      bedrooms: parsedInput.bedrooms,
      bathrooms: parsedInput.bathrooms,
      floors: parsedInput.floors,
      price_from: parsedInput.priceFrom,
      show_price: parsedInput.showPrice,
      specs: {
        features: parsedInput.features,
        materials: parsedInput.materials,
        price_includes: parsedInput.priceIncludes,
        price_excludes: parsedInput.priceExcludes,
      },
    };
    let result;
    if (parsedInput.id) {
      result = await admin
        .from("unit_types")
        .update(values)
        .eq("id", parsedInput.id)
        .eq("project_id", parsedInput.projectId)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle();
      if (!result.error && !result.data) throw new ActionError("Tipe unit tidak ditemukan.");
    } else {
      const slug = slugify(parsedInput.name, 60);
      if (!slug) throw new ActionError("Nama tipe harus berisi huruf atau angka.");
      const { data: last } = await admin
        .from("unit_types")
        .select("sort_order")
        .eq("project_id", parsedInput.projectId)
        .is("deleted_at", null)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      result = await admin
        .from("unit_types")
        .insert({
          ...values,
          project_id: parsedInput.projectId,
          slug,
          sort_order: (last?.sort_order ?? 0) + 1,
          created_by: ctx.userId,
        })
        .select("id")
        .single();
    }
    if (result.error) {
      if (result.error.code === "23505")
        throw new ActionError("Nama tipe ini sudah dipakai di proyek yang sama.");
      throw new Error(`Tipe unit gagal disimpan: ${result.error.message}`);
    }
    updateTag(CACHE_TAGS.projects);
    return { id: result.data?.id ?? parsedInput.id };
  });

export const removeUnitTypeAction = managerClient
  .inputSchema(removeUnitTypeSchema)
  .action(async ({ parsedInput }) => {
    const admin = createSupabaseAdminClient();
    const { count, error: countError } = await admin
      .from("units")
      .select("id", { count: "exact", head: true })
      .eq("unit_type_id", parsedInput.id)
      .is("deleted_at", null);
    if (countError) throw new Error(`Tipe unit gagal diperiksa: ${countError.message}`);
    if (count) throw new ActionError("Tipe ini masih dipakai unit. Pindahkan unitnya dulu.");
    const { data, error } = await admin
      .from("unit_types")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", parsedInput.id)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(`Tipe unit gagal dihapus: ${error.message}`);
    if (!data) throw new ActionError("Tipe unit tidak ditemukan.");
    updateTag(CACHE_TAGS.projects);
    return { removed: true };
  });
export const removeFloorPlanAction = managerClient
  .inputSchema(removeUnitTypeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("clear_unit_type_floor_plan", {
      p_type: parsedInput.id,
    });
    if (error) throw rpcError(error, "Denah gagal dihapus");
    if (data) await ctx.supabase.storage.from("public-assets").remove([data]);
    updateTag(CACHE_TAGS.projects);
    return { removed: true };
  });
