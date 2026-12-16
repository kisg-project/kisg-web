"use server";

import { APPOINTMENT_KIND_LABEL, APPOINTMENT_STATUS_LABEL, CRM_MANAGER_ROLES } from "@/config/crm";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { logExport } from "@/lib/export/audit";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDateTimeWIB, normalizePhoneID } from "@/lib/format";
import {
  agendaInstant,
  appointmentOutcomeSchema,
  appointmentSchema,
  availabilitySchema,
  changeStageSchema,
  createLeadSchema,
  crmSettingsSchema,
  distributionSchema,
  leadLabelsSchema,
  leadTaskDoneSchema,
  leadTaskSchema,
  logActivitySchema,
  logWhatsappSchema,
  mergeLeadsSchema,
  reassignLeadSchema,
  removeWaTemplateSchema,
  waTemplateSchema,
} from "./schemas";
import { leadExport, leadExportRequestSchema } from "./export";
import { listLeads } from "./queries";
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

async function visibleLead(
  supabase: Parameters<Parameters<typeof crmClient.action>[0]>[0]["ctx"]["supabase"],
  leadId: string,
) {
  const { data } = await supabase
    .from("leads")
    .select("id, owner_id")
    .eq("id", leadId)
    .maybeSingle();
  if (!data) throw new ActionError("Lead tidak ditemukan atau bukan milik Anda.");
  return data;
}

export const createAppointmentAction = crmClient
  .inputSchema(appointmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const lead = await visibleLead(ctx.supabase, parsedInput.leadId);
    const startsAt = agendaInstant(parsedInput.date, parsedInput.time);
    if (Date.parse(startsAt) < Date.now() - 60 * 60 * 1000) {
      throw new ActionError("Jadwal tidak boleh di masa lalu.");
    }
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("lead_appointments")
      .upsert(
        {
          lead_id: lead.id,
          kind: parsedInput.kind,
          starts_at: startsAt,
          location: parsedInput.location ?? null,
          note: parsedInput.note ?? null,
          assigned_to: lead.owner_id ?? ctx.userId,
          client_id: parsedInput.clientId,
          created_by: ctx.userId,
        },
        { onConflict: "client_id", ignoreDuplicates: true },
      )
      .select("id");
    if (error) throw new Error(`Jadwal gagal disimpan: ${error.message}`);
    if (data.length > 0) {
      await admin.from("lead_activities").insert({
        lead_id: lead.id,
        actor_id: ctx.userId,
        type: parsedInput.kind === "survei" ? "survei" : "pertemuan",
        body: `${APPOINTMENT_KIND_LABEL[parsedInput.kind]} dijadwalkan ${formatDateTimeWIB(startsAt)}${parsedInput.location ? `, ${parsedInput.location}` : ""}`,
        meta: { appointment: data[0]?.id ?? null },
      });
    }
    return { ok: true as const };
  });

export const completeAppointmentAction = crmClient
  .inputSchema(appointmentOutcomeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: appointment } = await ctx.supabase
      .from("lead_appointments")
      .select("id, lead_id, kind, status")
      .eq("id", parsedInput.id)
      .maybeSingle();
    if (!appointment) throw new ActionError("Jadwal tidak ditemukan atau bukan milik Anda.");
    if (appointment.status !== "terjadwal")
      throw new ActionError("Hasil jadwal ini sudah dicatat.");
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("lead_appointments")
      .update({
        status: parsedInput.status,
        outcome: parsedInput.outcome ?? null,
        completed_at: new Date().toISOString(),
      })
      .eq("id", appointment.id)
      .eq("status", "terjadwal");
    if (error) throw new Error(`Hasil jadwal gagal disimpan: ${error.message}`);
    await admin.from("lead_activities").insert({
      lead_id: appointment.lead_id,
      actor_id: ctx.userId,
      type: appointment.kind === "survei" ? "survei" : "pertemuan",
      body: `${APPOINTMENT_KIND_LABEL[appointment.kind]} ${APPOINTMENT_STATUS_LABEL[parsedInput.status].toLowerCase()}${parsedInput.outcome ? `: ${parsedInput.outcome}` : ""}`,
      meta: { appointment: appointment.id, status: parsedInput.status },
    });
    return { ok: true as const };
  });

export const createLeadTaskAction = crmClient
  .inputSchema(leadTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const lead = await visibleLead(ctx.supabase, parsedInput.leadId);
    const { error } = await createSupabaseAdminClient()
      .from("lead_tasks")
      .upsert(
        {
          lead_id: lead.id,
          title: parsedInput.title,
          due_at: agendaInstant(parsedInput.date, parsedInput.time),
          assigned_to: lead.owner_id ?? ctx.userId,
          client_id: parsedInput.clientId,
          created_by: ctx.userId,
        },
        { onConflict: "client_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`Tugas gagal disimpan: ${error.message}`);
    return { ok: true as const };
  });

export const completeLeadTaskAction = crmClient
  .inputSchema(leadTaskDoneSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: task } = await ctx.supabase
      .from("lead_tasks")
      .select("id, lead_id, title, done_at")
      .eq("id", parsedInput.id)
      .maybeSingle();
    if (!task) throw new ActionError("Tugas tidak ditemukan atau bukan milik Anda.");
    if (task.done_at) return { ok: true as const };
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("lead_tasks")
      .update({ done_at: new Date().toISOString() })
      .eq("id", task.id)
      .is("done_at", null);
    if (error) throw new Error(`Tugas gagal ditandai selesai: ${error.message}`);
    await admin.from("lead_activities").insert({
      lead_id: task.lead_id,
      actor_id: ctx.userId,
      type: "catatan",
      body: `Tugas selesai: ${task.title}`,
      meta: { task: task.id },
    });
    return { ok: true as const };
  });

export const mergeLeadsAction = managerClient
  .inputSchema(mergeLeadsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("merge_leads", {
      p_primary: parsedInput.primaryId,
      p_duplicate: parsedInput.duplicateId,
    });
    if (error) {
      if (error.code === "22023" || error.code === "42501") throw new ActionError(error.message);
      throw new Error(`Lead gagal digabung: ${error.message}`);
    }
    return { merged: true };
  });

export const exportLeadsAction = crmClient
  .inputSchema(leadExportRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { format, ...filter } = parsedInput;
    const report = leadExport({
      leads: await listLeads(5000),
      filter,
      userId: ctx.userId,
      generatedAt: new Date().toISOString(),
    });
    await logExport(ctx.supabase, "lead_crm", {
      format,
      rows: report.sheets[0]?.rows.length ?? 0,
      ...filter,
    });
    return report;
  });
