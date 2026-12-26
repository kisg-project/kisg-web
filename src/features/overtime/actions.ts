"use server";

import { z } from "zod";
import { OVERTIME_ROLES, OVERTIME_RULE_ROLES } from "@/config/overtime";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { overtimeCancelSchema, overtimeRequestSchema, overtimeSettingsSchema } from "./schemas";
import { overtimeRange, overtimeTimes } from "./utils";

const employeeAction = roleActionClient(OVERTIME_ROLES);
const rulesAction = roleActionClient(OVERTIME_RULE_ROLES);

const HREF = (id: string) => `/portal/lembur?lembur=${id}`;

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023") return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data lembur tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function overtimeHeader(id: string) {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("overtime_requests")
    .select("number, user_id, work_date, starts_at, ends_at")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { data: person } = await admin
    .from("profiles")
    .select("full_name, email")
    .eq("id", data.user_id)
    .maybeSingle();
  return {
    number: data.number,
    userId: data.user_id,
    fullName: person?.full_name || person?.email || "Karyawan",
    times: overtimeTimes({
      workDate: data.work_date,
      startsAt: data.starts_at,
      endsAt: data.ends_at,
    }),
  };
}

export const requestOvertimeAction = employeeAction
  .inputSchema(overtimeRequestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const range = overtimeRange(parsedInput.workDate, parsedInput.startTime, parsedInput.endTime);
    if (parsedInput.id) {
      const { error } = await ctx.supabase.rpc("update_overtime_request", {
        p_id: parsedInput.id,
        p_starts_at: range.startsAt,
        p_ends_at: range.endsAt,
        p_reason: parsedInput.reason,
      });
      if (error) throw writeError(error, "Pengajuan lembur gagal diubah");
      return { id: parsedInput.id, created: false };
    }
    const { data, error } = await ctx.supabase.rpc("request_overtime", {
      p_starts_at: range.startsAt,
      p_ends_at: range.endsAt,
      p_reason: parsedInput.reason,
      ...(parsedInput.userId && parsedInput.userId !== ctx.userId
        ? { p_user: parsedInput.userId }
        : {}),
    });
    if (error) throw writeError(error, "Pengajuan lembur gagal dikirim");
    const id = z.uuid().parse(data);
    const [assignees, header] = await Promise.all([
      openApprovalAssignees("lembur", id),
      overtimeHeader(id),
    ]);
    if (header) {
      await notify(
        assignees.filter((person) => person !== ctx.userId),
        {
          kind: "persetujuan_baru",
          title: `Lembur ${header.fullName} menunggu persetujuan Anda`,
          body: `${header.number}, ${header.times}`,
          href: "/portal/persetujuan",
          dedupeKey: `lembur:${id}:menunggu:${Date.now().toString(36)}`,
          email: true,
        },
      );
      if (header.userId !== ctx.userId) {
        await notify([header.userId], {
          kind: "lembur_diajukan",
          title: "Lembur diajukan untuk Anda",
          body: `${header.number}, ${header.times}`,
          href: HREF(id),
          dedupeKey: `lembur:${id}:diajukan`,
          email: true,
        });
      }
    }
    return { id, created: true };
  });

export const cancelOvertimeAction = employeeAction
  .inputSchema(overtimeCancelSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("cancel_overtime_request", {
      p_id: parsedInput.id,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Pengajuan lembur gagal dibatalkan");
    if (data === "disetujui") {
      const header = await overtimeHeader(parsedInput.id);
      if (header && header.userId !== ctx.userId) {
        await notify([header.userId], {
          kind: "lembur_diputuskan",
          title: `Lembur ${header.number} dibatalkan`,
          body: parsedInput.note || header.times,
          href: HREF(parsedInput.id),
          dedupeKey: `lembur:${parsedInput.id}:dibatalkan`,
          email: true,
        });
      }
    }
    return { id: parsedInput.id };
  });

export const saveOvertimeSettingsAction = rulesAction
  .inputSchema(overtimeSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_overtime_settings", {
      p_workday_max_minutes: parsedInput.workdayMaxMinutes,
      p_weekly_max_minutes: parsedInput.weeklyMaxMinutes,
      p_rest_day_max_minutes: parsedInput.restDayMaxMinutes,
      p_round_minutes: parsedInput.roundMinutes,
      p_request_before: parsedInput.requestBefore,
    });
    if (error) throw writeError(error, "Aturan lembur gagal disimpan");
    return { saved: true };
  });
