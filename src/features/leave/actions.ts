"use server";

import { z } from "zod";
import { LEAVE_MANAGE_ROLES, LEAVE_ROLES, LEAVE_RULE_ROLES } from "@/config/leave";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  holidayDateSchema,
  holidaySchema,
  leaveAdjustSchema,
  leaveCancelSchema,
  leaveIdSchema,
  leavePreviewSchema,
  leaveRequestSchema,
  leaveSettingsSchema,
  leaveTypeSchema,
} from "./schemas";
import { leaveDates } from "./utils";

const employeeAction = roleActionClient(LEAVE_ROLES);
const managerAction = roleActionClient(LEAVE_MANAGE_ROLES);
const rulesAction = roleActionClient(LEAVE_RULE_ROLES);

const HREF = (id: string) => `/portal/cuti?cuti=${id}`;

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data cuti tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function leaveHeader(id: string) {
  const { data } = await createSupabaseAdminClient()
    .from("leave_requests")
    .select("number, type_name, user_id, requested_by, starts_on, ends_on, half, days, status")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { data: person } = await createSupabaseAdminClient()
    .from("profiles")
    .select("full_name, email")
    .eq("id", data.user_id)
    .maybeSingle();
  return {
    ...data,
    fullName: person?.full_name || person?.email || "Karyawan",
    dates: leaveDates({ startsOn: data.starts_on, endsOn: data.ends_on, half: data.half }),
  };
}

export const requestLeaveAction = employeeAction
  .inputSchema(leaveRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const shared = {
      p_type: parsedInput.typeId,
      p_starts_on: parsedInput.startsOn,
      p_ends_on: parsedInput.endsOn,
      p_reason: parsedInput.reason,
      ...(parsedInput.half ? { p_half: parsedInput.half } : {}),
      ...(parsedInput.handover ? { p_handover: parsedInput.handover } : {}),
      ...(parsedInput.attachmentPath && parsedInput.attachmentType
        ? {
            p_attachment_path: parsedInput.attachmentPath,
            p_attachment_type: parsedInput.attachmentType,
          }
        : {}),
    };
    if (parsedInput.id) {
      const { error } = await ctx.supabase.rpc("update_leave_request", {
        ...shared,
        p_id: parsedInput.id,
      });
      if (error) throw writeError(error, "Pengajuan cuti gagal diubah");
      return { id: parsedInput.id, created: false };
    }
    const { data, error } = await ctx.supabase.rpc("request_leave", {
      ...shared,
      ...(parsedInput.userId && parsedInput.userId !== ctx.userId
        ? { p_user: parsedInput.userId }
        : {}),
    });
    if (error) throw writeError(error, "Pengajuan cuti gagal dikirim");
    const id = z.uuid().parse(data);
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("cuti", id),
      leaveHeader(id),
    ]);
    if (header) {
      await notify(
        assignees.filter((person) => person !== ctx.userId),
        {
          kind: "persetujuan_baru",
          title: `${header.type_name} ${header.fullName} menunggu persetujuan Anda`,
          body: `${header.number}, ${header.dates}`,
          href: "/portal/persetujuan",
          dedupeKey: `cuti:${id}:menunggu:${Date.now().toString(36)}`,
          email: true,
        },
      );
      if (header.user_id !== ctx.userId) {
        await notify([header.user_id], {
          kind: "cuti_diajukan",
          title: `HR mengajukan ${header.type_name.toLowerCase()} untuk Anda`,
          body: `${header.number}, ${header.dates}`,
          href: HREF(id),
          dedupeKey: `cuti:${id}:diajukan`,
          email: true,
        });
      }
    }
    return { id, created: true };
  });

export const cancelLeaveAction = employeeAction
  .inputSchema(leaveCancelSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("cancel_leave_request", {
      p_id: parsedInput.id,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Pengajuan cuti gagal dibatalkan");
    if (data === "disetujui") {
      const header = await leaveHeader(parsedInput.id);
      if (header && header.user_id !== ctx.userId) {
        await notify([header.user_id], {
          kind: "cuti_diputuskan",
          title: `${header.type_name} ${header.number} dibatalkan HR`,
          body: parsedInput.note || header.dates,
          href: HREF(parsedInput.id),
          dedupeKey: `cuti:${parsedInput.id}:dibatalkan`,
          email: true,
        });
      }
    }
    return { id: parsedInput.id };
  });

export const previewLeaveDaysAction = employeeAction
  .inputSchema(leavePreviewSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("leave_day_preview", {
      p_type: parsedInput.typeId,
      p_starts_on: parsedInput.startsOn,
      p_ends_on: parsedInput.endsOn,
      ...(parsedInput.half ? { p_half: parsedInput.half } : {}),
      ...(parsedInput.userId && parsedInput.userId !== ctx.userId
        ? { p_user: parsedInput.userId }
        : {}),
    });
    if (error) throw writeError(error, "Jumlah hari gagal dihitung");
    return { days: data };
  });

export const adjustLeaveBalanceAction = managerAction
  .inputSchema(leaveAdjustSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("adjust_leave_balance", {
      p_user: parsedInput.userId,
      p_days: parsedInput.days,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Saldo cuti gagal diubah");
    return { userId: parsedInput.userId };
  });

export const saveLeaveSettingsAction = rulesAction
  .inputSchema(leaveSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_leave_settings", {
      p_annual_days: parsedInput.annualDays,
      p_eligible_after_months: parsedInput.eligibleAfterMonths,
      p_prorate_first_year: parsedInput.prorateFirstYear,
      p_carry_over_max: parsedInput.carryOverMax,
      p_carry_over_expires_month: parsedInput.carryOverExpiresMonth,
    });
    if (error) throw writeError(error, "Aturan cuti gagal disimpan");
    return { saved: true };
  });

export const saveLeaveTypeAction = rulesAction
  .inputSchema(leaveTypeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_leave_type", {
      p_name: parsedInput.name,
      p_uses_balance: parsedInput.usesBalance,
      p_paid: parsedInput.paid,
      p_attachment_rule: parsedInput.attachmentRule,
      p_day_basis: parsedInput.dayBasis,
      p_allow_half_day: parsedInput.allowHalfDay,
      p_min_notice_days: parsedInput.minNoticeDays,
      ...(parsedInput.maxDays !== null ? { p_max_days: parsedInput.maxDays } : {}),
      ...(parsedInput.gender ? { p_gender: parsedInput.gender } : {}),
      ...(parsedInput.description ? { p_description: parsedInput.description } : {}),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Jenis cuti gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const removeLeaveTypeAction = rulesAction
  .inputSchema(leaveIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_leave_type", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Jenis cuti gagal dihapus");
    return { id: parsedInput.id };
  });

export const saveHolidayAction = managerAction
  .inputSchema(holidaySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_public_holiday", {
      p_on: parsedInput.date,
      p_name: parsedInput.name,
      p_kind: parsedInput.kind,
    });
    if (error) throw writeError(error, "Hari libur gagal disimpan");
    return { date: parsedInput.date };
  });

export const removeHolidayAction = managerAction
  .inputSchema(holidayDateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_public_holiday", { p_on: parsedInput.date });
    if (error) throw writeError(error, "Hari libur gagal dihapus");
    return { date: parsedInput.date };
  });
