"use server";

import { z } from "zod";
import { PAYROLL_ROLES } from "@/config/payroll";
import { openApprovalAssignees } from "@/features/approvals/server";
import { notify } from "@/features/notifications/server";
import { formatMonth, formatRupiah } from "@/lib/format";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { calculatePeriod, recalculateSlip } from "./draft";
import {
  addPayrollLineSchema,
  bpjsRateSchema,
  closeLoanSchema,
  createPayrollDraftSchema,
  editPayrollLineSchema,
  payrollLineRefSchema,
  employeeComponentSchema,
  employeePayrollSettingsSchema,
  endEmployeeComponentSchema,
  payrollComponentSchema,
  payrollIdSchema,
  payrollSettingsSchema,
  pph21BracketSchema,
  pph21SettingsSchema,
  ptkpSchema,
  requestLoanSchema,
} from "./schemas";

const payrollAction = roleActionClient(PAYROLL_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data gaji tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

export const savePayrollSettingsAction = payrollAction
  .inputSchema(payrollSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_payroll_settings", {
      p_period_start_day: parsedInput.periodStartDay,
      p_pay_day: parsedInput.payDay,
      p_pay_next_month: parsedInput.payNextMonth,
      p_deduct_late: parsedInput.deductLate,
      p_late_mode: parsedInput.lateMode,
      p_late_amount: parsedInput.lateAmount,
      p_deduct_early_leave: parsedInput.deductEarlyLeave,
      p_half_day_minutes: parsedInput.halfDayMinutes,
      p_deduct_absent: parsedInput.deductAbsent,
      p_forgot_clock_out_present: parsedInput.forgotClockOutPresent,
      p_max_deduction_percent: parsedInput.maxDeductionPercent,
      p_late_reminder_count: parsedInput.lateReminderCount,
      p_bpjs_enabled: parsedInput.bpjsEnabled,
      p_pph21_enabled: parsedInput.pph21Enabled,
    });
    if (error) throw writeError(error, "Aturan gaji gagal disimpan");
    return { saved: true };
  });

export const savePph21SettingsAction = payrollAction
  .inputSchema(pph21SettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_pph21_settings", {
      p_job_cost_percent: parsedInput.jobCostPercent,
      p_job_cost_annual_max: parsedInput.jobCostAnnualMax,
      p_daily_free_max: parsedInput.dailyFreeMax,
      p_daily_rate: parsedInput.dailyRate,
      p_daily_max: parsedInput.dailyMax,
    });
    if (error) throw writeError(error, "Aturan PPh 21 gagal disimpan");
    return { saved: true };
  });

export const savePayrollComponentAction = payrollAction
  .inputSchema(payrollComponentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_payroll_component", {
      p_name: parsedInput.name,
      p_kind: parsedInput.kind,
      p_calc: parsedInput.calc,
      p_taxable: parsedInput.taxable,
      p_bpjs_base: parsedInput.bpjsBase,
      p_overtime_base: parsedInput.overtimeBase,
      ...(parsedInput.defaultAmount !== null
        ? { p_default_amount: parsedInput.defaultAmount }
        : {}),
      ...(parsedInput.defaultPercent !== null
        ? { p_default_percent: parsedInput.defaultPercent }
        : {}),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Komponen gaji gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const removePayrollComponentAction = payrollAction
  .inputSchema(payrollIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_payroll_component", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Komponen gaji gagal dihapus");
    return { id: parsedInput.id };
  });

export const setEmployeeComponentAction = payrollAction
  .inputSchema(employeeComponentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("set_employee_component", {
      p_user: parsedInput.userId,
      p_component: parsedInput.componentId,
      p_from: parsedInput.effectiveFrom,
      ...(parsedInput.calc !== "persen_upah" && parsedInput.amount !== null
        ? { p_amount: parsedInput.amount }
        : {}),
      ...(parsedInput.calc === "persen_upah" && parsedInput.percent !== null
        ? { p_percent: parsedInput.percent }
        : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Komponen karyawan gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const endEmployeeComponentAction = payrollAction
  .inputSchema(endEmployeeComponentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("end_employee_component", {
      p_id: parsedInput.id,
      p_to: parsedInput.effectiveTo,
    });
    if (error) throw writeError(error, "Komponen karyawan gagal diakhiri");
    return { id: parsedInput.id };
  });

export const saveEmployeePayrollSettingsAction = payrollAction
  .inputSchema(employeePayrollSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_employee_payroll_settings", {
      p_user: parsedInput.userId,
      p_ptkp_status: parsedInput.ptkpStatus,
      p_pph21: parsedInput.pph21,
      p_bpjs_kesehatan: parsedInput.bpjsKesehatan,
      p_bpjs_jht: parsedInput.bpjsJht,
      p_bpjs_jp: parsedInput.bpjsJp,
      p_bpjs_jkk_jkm: parsedInput.bpjsJkkJkm,
    });
    if (error) throw writeError(error, "Pajak dan BPJS karyawan gagal disimpan");
    return { userId: parsedInput.userId };
  });

export const saveBpjsRateAction = payrollAction
  .inputSchema(bpjsRateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_bpjs_rate", {
      p_program: parsedInput.program,
      p_employer_percent: parsedInput.employerPercent,
      p_employee_percent: parsedInput.employeePercent,
      p_effective_from: parsedInput.effectiveFrom,
      ...(parsedInput.wageCap !== null ? { p_wage_cap: parsedInput.wageCap } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Tarif BPJS gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

export const removeBpjsRateAction = payrollAction
  .inputSchema(payrollIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_bpjs_rate", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Tarif BPJS gagal dihapus");
    return { id: parsedInput.id };
  });

export const savePtkpAction = payrollAction
  .inputSchema(ptkpSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_ptkp", {
      p_status: parsedInput.status,
      p_annual_amount: parsedInput.annualAmount,
      p_category: parsedInput.category,
    });
    if (error) throw writeError(error, "PTKP gagal disimpan");
    return { status: parsedInput.status };
  });

export const savePph21BracketAction = payrollAction
  .inputSchema(pph21BracketSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_pph21_bracket", {
      p_scheme: parsedInput.scheme,
      p_lower_bound: parsedInput.lowerBound,
      p_rate: parsedInput.rate,
      ...(parsedInput.upperBound !== null ? { p_upper_bound: parsedInput.upperBound } : {}),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Lapisan tarif gagal disimpan");
    return { id: z.uuid().parse(data) };
  });

const periodKey = (year: number, month: number) =>
  `${String(year)}-${String(month).padStart(2, "0")}`;

export const calculatePayrollDraftAction = payrollAction
  .inputSchema(createPayrollDraftSchema)
  .action(async ({ parsedInput, ctx }) => {
    const id = await calculatePeriod(ctx.supabase, ctx.userId, parsedInput.year, parsedInput.month);
    return { id, key: periodKey(parsedInput.year, parsedInput.month) };
  });

export const deletePayrollDraftAction = payrollAction
  .inputSchema(payrollIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_payroll_period", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Draf gaji gagal dihapus");
    return { id: parsedInput.id };
  });

export const editPayrollLineAction = payrollAction
  .inputSchema(editPayrollLineSchema)
  .action(async ({ parsedInput, ctx }) => {
    await recalculateSlip(ctx.supabase, ctx.userId, parsedInput.slipId, (edits, lines) => {
      const line = lines.find((item) => item.code === parsedInput.code);
      if (!line) throw new ActionError("Baris gaji tidak ditemukan. Muat ulang halaman.");
      return [
        ...edits.filter((edit) => edit.code !== parsedInput.code),
        {
          code: line.code,
          kind: line.kind,
          label: line.label,
          amount: parsedInput.amount,
          note: parsedInput.note,
          taxable: line.taxable,
          manual: line.auto_amount === null,
        },
      ];
    });
    return { code: parsedInput.code };
  });

export const resetPayrollLineAction = payrollAction
  .inputSchema(payrollLineRefSchema)
  .action(async ({ parsedInput, ctx }) => {
    await recalculateSlip(ctx.supabase, ctx.userId, parsedInput.slipId, (edits, lines) => {
      const line = lines.find((item) => item.code === parsedInput.code);
      if (!line || line.auto_amount === null)
        throw new ActionError("Baris ini tidak punya hitungan sistem.");
      return edits.filter((edit) => edit.code !== parsedInput.code);
    });
    return { code: parsedInput.code };
  });

export const addPayrollLineAction = payrollAction
  .inputSchema(addPayrollLineSchema)
  .action(async ({ parsedInput, ctx }) => {
    const code = `manual:${parsedInput.id}`;
    await recalculateSlip(ctx.supabase, ctx.userId, parsedInput.slipId, (edits) => [
      ...edits.filter((edit) => edit.code !== code),
      {
        code,
        kind: parsedInput.kind,
        label: parsedInput.label,
        amount: parsedInput.amount,
        note: parsedInput.note,
        taxable: parsedInput.taxable,
        manual: true,
      },
    ]);
    return { code };
  });

export const removePayrollLineAction = payrollAction
  .inputSchema(payrollLineRefSchema)
  .action(async ({ parsedInput, ctx }) => {
    await recalculateSlip(ctx.supabase, ctx.userId, parsedInput.slipId, (edits, lines) => {
      const line = lines.find((item) => item.code === parsedInput.code);
      if (!line || line.auto_amount !== null)
        throw new ActionError("Hanya baris tambahan manual yang bisa dihapus.");
      return edits.filter((edit) => edit.code !== parsedInput.code);
    });
    return { code: parsedInput.code };
  });

export const removePph21BracketAction = payrollAction
  .inputSchema(payrollIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_pph21_bracket", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Lapisan tarif gagal dihapus");
    return { id: parsedInput.id };
  });

export const requestLoanAction = payrollAction
  .inputSchema(requestLoanSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("request_employee_loan", {
      p_id: parsedInput.id,
      p_user: parsedInput.userId,
      p_amount: parsedInput.amount,
      p_installment: parsedInput.installment,
      p_start_month: parsedInput.startMonth,
      p_purpose: parsedInput.purpose,
    });
    if (error) throw writeError(error, "Kasbon gagal dicatat");
    const id = z.uuid().parse(data);
    const admin = createSupabaseAdminClient();
    const [assignees, loan] = await Promise.all([
      openApprovalAssignees("kasbon", id),
      admin
        .from("employee_loans")
        .select("number, user_id, amount, installment, start_month")
        .eq("id", id)
        .maybeSingle(),
    ]);
    if (loan.data) {
      const { data: person } = await admin
        .from("profiles")
        .select("full_name, email")
        .eq("id", loan.data.user_id)
        .maybeSingle();
      await notify(
        assignees.filter((user) => user !== ctx.userId),
        {
          kind: "persetujuan_baru",
          title: `Kasbon ${person?.full_name || person?.email || "karyawan"} menunggu persetujuan Anda`,
          body: `${loan.data.number}, ${formatRupiah(loan.data.amount)}, cicilan ${formatRupiah(loan.data.installment)} mulai ${formatMonth(loan.data.start_month)}`,
          href: "/portal/persetujuan",
          dedupeKey: `kasbon:${id}:menunggu`,
          email: true,
        },
      );
    }
    return { id };
  });

export const closeLoanAction = payrollAction
  .inputSchema(closeLoanSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("close_employee_loan", {
      p_id: parsedInput.id,
      p_status: parsedInput.status,
      p_note: parsedInput.note,
    });
    if (error)
      throw writeError(
        error,
        parsedInput.status === "lunas" ? "Kasbon gagal ditandai lunas" : "Kasbon gagal dibatalkan",
      );
    return { id: parsedInput.id, status: parsedInput.status };
  });
