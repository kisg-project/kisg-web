"use server";

import { CRM_MANAGER_ROLES } from "@/config/crm";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizePhoneID } from "@/lib/format";
import {
  availabilitySchema,
  changeStageSchema,
  createLeadSchema,
  crmSettingsSchema,
  distributionSchema,
  leadLabelsSchema,
  logActivitySchema,
  logWhatsappSchema,
  reassignLeadSchema,
  removeWaTemplateSchema,
  waTemplateSchema,
} from "./schemas";
import { lostReasonText } from "./utils";
import { notifyLeadEntry, notifyLeadReassigned } from "./server/notify-lead";

const crmClient = roleActionClient(["owner", "admin", "marketing_manager", "marketing"]);
const managerClient = roleActionClient(CRM_MANAGER_ROLES);

export const createLeadAction = crmClient
  .inputSchema(createLeadSchema)
  .action(async ({ parsedInput, ctx }) => {
    const phone = normalizePhoneID(parsedInput.phone);
    if (!phone) throw new ActionError("Isi nomor HP yang valid, misal 0812...");
    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("leads")
      .select("id")
      .eq("phone", phone)
      .is("deleted_at", null)
      .is("merged_into_id", null)
      .maybeSingle();
    if (existing) throw new ActionError("Nomor HP ini sudah terdaftar sebagai lead.");
    const ownsLead = ctx.roles.includes("marketing");
    const { data, error } = await admin
      .from("leads")
      .insert({
        full_name: parsedInput.fullName,
        phone,
        email: parsedInput.email ?? null,
        project_id: parsedInput.projectId ?? null,
        source_kind: parsedInput.source,
        source_detail: "Input portal",
        note: parsedInput.note ?? null,
        consent_pdp_at: new Date().toISOString(),
        consent_text_version: PRIVACY_POLICY_VERSION,
        owner_id: ownsLead ? ctx.userId : null,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505")
        throw new ActionError("Nomor HP ini sudah terdaftar sebagai lead.");
      throw new Error(`Lead gagal disimpan: ${error.message}`);
    }
    if (!ownsLead) await notifyLeadEntry(data.id);
    return { id: data.id };
  });

export const changeStageAction = crmClient
  .inputSchema(changeStageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: before } = await ctx.supabase
      .from("leads")
      .select("stage")
      .eq("id", parsedInput.leadId)
      .maybeSingle();
    if (!before) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
    if (before.stage === parsedInput.stage) return { ok: true as const };
    const lost = parsedInput.stage === "batal";
    const lostCode = lost ? (parsedInput.lostReasonCode ?? null) : null;
    const lostDetail = lost ? (parsedInput.lostReason ?? null) : null;
    const { data: updated, error } = await ctx.supabase
      .from("leads")
      .update({
        stage: parsedInput.stage,
        lost_reason: lostDetail,
        lost_reason_code: lostCode,
        last_activity_at: new Date().toISOString(),
      })
      .eq("id", parsedInput.leadId)
      .select("id");
    if (error) throw new Error(`Tahap gagal disimpan: ${error.message}`);
    if (updated.length === 0) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
    await createSupabaseAdminClient()
      .from("lead_activities")
      .insert({
        lead_id: parsedInput.leadId,
        actor_id: ctx.userId,
        type: "perubahan_tahap",
        body: lost ? lostReasonText(lostCode, lostDetail) : null,
        meta: {
          from: before.stage,
          to: parsedInput.stage,
          ...(lostCode ? { reason: lostCode } : {}),
        },
      });
    return { ok: true as const };
  });

export const logActivityAction = crmClient
  .inputSchema(logActivitySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: lead } = await ctx.supabase
      .from("leads")
      .select("id")
      .eq("id", parsedInput.leadId)
      .maybeSingle();
    if (!lead) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
    const { error } = await createSupabaseAdminClient().from("lead_activities").upsert(
      {
        lead_id: parsedInput.leadId,
        actor_id: ctx.userId,
        type: parsedInput.type,
        body: parsedInput.body,
        client_id: parsedInput.clientId,
      },
      { onConflict: "client_id", ignoreDuplicates: true },
    );
    if (error) throw new Error(`Aktivitas gagal disimpan: ${error.message}`);
    return { ok: true as const };
  });

export const reassignLeadAction = managerClient
  .inputSchema(reassignLeadSchema)
  .action(async ({ parsedInput, ctx }) => {
    const target = parsedInput.toUserId === "antrean" ? null : parsedInput.toUserId;
    const { error } = await ctx.supabase.rpc("reassign_lead", {
      p_lead: parsedInput.leadId,
      ...(target ? { p_to: target } : {}),
    });
    if (error) {
      if (error.code === "22023" || error.code === "42501") throw new ActionError(error.message);
      throw new Error(`Lead gagal dipindahkan: ${error.message}`);
    }
    if (target && target !== ctx.userId) {
      const { data: lead } = await ctx.supabase
        .from("leads")
        .select("full_name")
        .eq("id", parsedInput.leadId)
        .maybeSingle();
      await notifyLeadReassigned(parsedInput.leadId, target, lead?.full_name ?? "Lead");
    }
    return { ok: true as const };
  });

export const saveCrmSettingsAction = roleActionClient(["owner", "admin"])
  .inputSchema(crmSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await createSupabaseAdminClient()
      .from("crm_settings")
      .update({
        sla_minutes: parsedInput.slaMinutes,
        updated_at: new Date().toISOString(),
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Pengaturan gagal disimpan: ${error.message}`);
    return { ok: true as const };
  });

function distributionError(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code === "22023" || error.code === "42501") throw new ActionError(error.message);
  throw new Error(`Pembagian lead gagal disimpan: ${error.message}`);
}

export const setDistributionAction = managerClient
  .inputSchema(distributionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_marketing_distribution", {
      p_user: parsedInput.userId,
      p_accepts: parsedInput.acceptsLeads,
      p_weight: parsedInput.weight,
      ...(parsedInput.dailyQuota === null ? {} : { p_quota: parsedInput.dailyQuota }),
    });
    distributionError(error);
    return { ok: true as const };
  });

export const setAvailabilityAction = roleActionClient(["marketing"])
  .inputSchema(availabilitySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: current } = await ctx.supabase
      .from("crm_marketing_settings")
      .select("weight, daily_quota")
      .eq("user_id", ctx.userId)
      .maybeSingle();
    const { error } = await ctx.supabase.rpc("set_marketing_distribution", {
      p_user: ctx.userId,
      p_accepts: parsedInput.acceptsLeads,
      ...(current ? { p_weight: current.weight } : {}),
      ...(current?.daily_quota ? { p_quota: current.daily_quota } : {}),
    });
    distributionError(error);
    return { acceptsLeads: parsedInput.acceptsLeads };
  });

export const saveLeadLabelsAction = crmClient
  .inputSchema(leadLabelsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("leads")
      .update({ temperature: parsedInput.temperature, tags: parsedInput.tags })
      .eq("id", parsedInput.leadId)
      .select("id");
    if (error) throw new Error(`Label lead gagal disimpan: ${error.message}`);
    if (data.length === 0) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
    return { ok: true as const };
  });

export const logWhatsappAction = crmClient
  .inputSchema(logWhatsappSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: lead } = await ctx.supabase
      .from("leads")
      .select("id")
      .eq("id", parsedInput.leadId)
      .maybeSingle();
    if (!lead) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
    let title: string | null = null;
    if (parsedInput.templateId) {
      const { data: template } = await ctx.supabase
        .from("wa_templates")
        .select("title")
        .eq("id", parsedInput.templateId)
        .maybeSingle();
      title = template?.title ?? null;
    }
    const { error } = await createSupabaseAdminClient()
      .from("lead_activities")
      .upsert(
        {
          lead_id: parsedInput.leadId,
          actor_id: ctx.userId,
          type: "whatsapp",
          body: title ? `Kirim pesan WhatsApp: ${title}` : "Membuka chat WhatsApp.",
          client_id: parsedInput.clientId,
          meta: parsedInput.templateId ? { template_id: parsedInput.templateId } : {},
        },
        { onConflict: "client_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`Aktivitas WhatsApp gagal dicatat: ${error.message}`);
    return { ok: true as const };
  });

export const saveWaTemplateAction = managerClient
  .inputSchema(waTemplateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = {
      stage: parsedInput.stage === "semua" ? null : parsedInput.stage,
      title: parsedInput.title,
      body: parsedInput.body,
    };
    if (parsedInput.id) {
      const { data, error } = await ctx.supabase
        .from("wa_templates")
        .update(values)
        .eq("id", parsedInput.id)
        .is("deleted_at", null)
        .select("id");
      if (error) throw new Error(`Template gagal disimpan: ${error.message}`);
      if (data.length === 0) throw new ActionError("Template tidak ditemukan.");
      return { id: parsedInput.id };
    }
    const { data, error } = await ctx.supabase
      .from("wa_templates")
      .insert({ ...values, sort_order: values.stage ? 1 : 0, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) throw new Error(`Template gagal disimpan: ${error.message}`);
    return { id: data.id };
  });

export const removeWaTemplateAction = managerClient
  .inputSchema(removeWaTemplateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("wa_templates")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", parsedInput.id)
      .is("deleted_at", null)
      .select("id");
    if (error) throw new Error(`Template gagal dihapus: ${error.message}`);
    if (data.length === 0) throw new ActionError("Template tidak ditemukan.");
    return { ok: true as const };
  });
