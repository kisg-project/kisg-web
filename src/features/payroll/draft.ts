import "server-only";
import { z } from "zod";
import type { PayrollLineKind } from "@/config/payroll";
import { toJakartaDateString } from "@/lib/format";
import { ActionError } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  attendanceEffect,
  computeSlip,
  type DraftAdjustment,
  type DraftInputs,
  type DraftResult,
  type DraftRules,
  type LineEdit,
} from "./engine";
import { settingsFromRow } from "./queries";
import { draftInputsListSchema, draftInputsSchema, draftRulesSchema } from "./schemas";
import type { BpjsRate, PayrollPeriodOption, PayrollSettings } from "./types";
import { currentBpjsRates, payrollPeriod, periodTitle, shiftPayDate } from "./utils";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

type StoredLine = {
  code: string;
  kind: PayrollLineKind;
  label: string;
  amount: number;
  auto_amount: number | null;
  note: string | null;
  taxable: boolean;
  attendance: boolean;
};

export function dbError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data gaji tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

export type PayrollBase = {
  settings: PayrollSettings;
  bpjsRates: BpjsRate[];
  brackets: DraftRules["brackets"];
  holidays: Set<string>;
  companyWorkdays: number[];
};

export async function loadPayrollBase(supabase: Client): Promise<PayrollBase> {
  const admin = createSupabaseAdminClient();
  const [settings, bpjs, brackets, holidays, schedule] = await Promise.all([
    supabase.from("payroll_settings").select("*").maybeSingle(),
    supabase
      .from("bpjs_rates")
      .select("id, program, employer_percent, employee_percent, wage_cap, effective_from, note"),
    supabase.from("pph21_brackets").select("scheme, lower_bound, upper_bound, rate"),
    supabase.from("public_holidays").select("holiday_on"),
    admin.from("work_schedules").select("workdays").eq("scope", "perusahaan").maybeSingle(),
  ]);
  for (const [label, result] of [
    ["Aturan gaji", settings],
    ["Tarif BPJS", bpjs],
    ["Tarif PPh 21", brackets],
    ["Hari libur", holidays],
    ["Jam kerja", schedule],
  ] as const)
    if (result.error) throw new Error(`${label} gagal dimuat: ${result.error.message}`);
  if (!settings.data)
    throw new ActionError("Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.");
  return {
    settings: settingsFromRow(settings.data),
    bpjsRates: (bpjs.data ?? []).map((row) => ({
      id: row.id,
      program: row.program,
      employerPercent: row.employer_percent,
      employeePercent: row.employee_percent,
      wageCap: row.wage_cap,
      effectiveFrom: row.effective_from,
      note: row.note,
    })),
    brackets: (brackets.data ?? []).map((row) => ({
      scheme: row.scheme,
      lowerBound: row.lower_bound,
      upperBound: row.upper_bound,
      rate: row.rate,
    })),
    holidays: new Set((holidays.data ?? []).map((row) => row.holiday_on)),
    companyWorkdays: schedule.data?.workdays ?? [1, 2, 3, 4, 5, 6],
  };
}

export function periodOf(base: PayrollBase, year: number, month: number): PayrollPeriodOption {
  const range = payrollPeriod(base.settings, year, month);
  return {
    year,
    month,
    title: periodTitle(year, month),
    startsOn: range.start,
    endsOn: range.end,
    payOn: shiftPayDate(range.payOn, base.holidays, base.companyWorkdays),
  };
}

function rulesOf(base: PayrollBase, month: number, on: string): DraftRules {
  const current = currentBpjsRates(base.bpjsRates, on);
  const bpjs: DraftRules["bpjs"] = {};
  for (const [program, rate] of current)
    bpjs[program] = {
      employerPercent: rate.employerPercent,
      employeePercent: rate.employeePercent,
      wageCap: rate.wageCap,
    };
  return {
    month,
    settings: {
      deductLate: base.settings.deductLate,
      lateMode: base.settings.lateMode,
      lateAmount: base.settings.lateAmount,
      deductEarlyLeave: base.settings.deductEarlyLeave,
      halfDayMinutes: base.settings.halfDayMinutes,
      deductAbsent: base.settings.deductAbsent,
      forgotClockOutPresent: base.settings.forgotClockOutPresent,
      maxDeductionPercent: base.settings.maxDeductionPercent,
      bpjsEnabled: base.settings.bpjsEnabled,
      pph21Enabled: base.settings.pph21Enabled,
      jobCostPercent: base.settings.jobCostPercent,
      jobCostAnnualMax: base.settings.jobCostAnnualMax,
      dailyFreeMax: base.settings.dailyFreeMax,
      dailyRate: base.settings.dailyRate,
      dailyMax: base.settings.dailyMax,
    },
    bpjs,
    brackets: base.brackets,
  };
}

async function inputsOf(supabase: Client, from: string, to: string, year: number) {
  const { data, error } = await supabase.rpc("payroll_period_inputs", {
    p_from: from,
    p_to: to,
    p_year: year,
  });
  if (error) throw dbError(error, "Data gaji gagal dikumpulkan");
  return draftInputsListSchema.parse(data);
}

function editOf(line: StoredLine): LineEdit | null {
  if (line.note === null) return null;
  return {
    code: line.code,
    kind: line.kind,
    label: line.label,
    amount: line.amount,
    note: line.note,
    taxable: line.taxable,
    manual: line.auto_amount === null,
  };
}

const signed = (line: { kind: PayrollLineKind; amount: number }) =>
  line.kind === "pendapatan" ? line.amount : line.kind === "potongan" ? -line.amount : 0;

async function adjustmentsBefore(
  supabase: Client,
  startsOn: string,
): Promise<Map<string, DraftAdjustment[]>> {
  const result = new Map<string, DraftAdjustment[]>();
  const previous = await supabase
    .from("payroll_periods")
    .select("id, year, month, starts_on, ends_on, rules")
    .lt("starts_on", startsOn)
    .order("starts_on", { ascending: false })
    .limit(3);
  if (previous.error) throw new Error(`Periode lalu gagal dimuat: ${previous.error.message}`);
  for (const period of previous.data) {
    const rules = draftRulesSchema.safeParse(period.rules);
    if (!rules.success) continue;
    const [stored, applied] = await Promise.all([
      supabase
        .from("payroll_slips")
        .select("user_id, lines:payroll_lines(kind, auto_amount, attendance)")
        .eq("period_id", period.id),
      supabase
        .from("payroll_lines")
        .select(
          "kind, auto_amount, amount, slip:payroll_slips!payroll_lines_slip_id_fkey(user_id, period:payroll_periods!payroll_slips_period_id_fkey(starts_on))",
        )
        .eq("code", `penyesuaian:${period.id}`),
    ]);
    if (stored.error) throw new Error(`Slip periode lalu gagal dimuat: ${stored.error.message}`);
    if (applied.error) throw new Error(`Penyesuaian gagal dimuat: ${applied.error.message}`);
    if (stored.data.length === 0) continue;
    const done = new Map<string, number>();
    for (const line of applied.data) {
      if (line.slip.period.starts_on >= startsOn) continue;
      const value = signed({ kind: line.kind, amount: line.auto_amount ?? line.amount });
      done.set(line.slip.user_id, (done.get(line.slip.user_id) ?? 0) + value);
    }
    const fresh = new Map(
      (await inputsOf(supabase, period.starts_on, period.ends_on, period.year)).map((item) => [
        item.userId,
        item,
      ]),
    );
    for (const slip of stored.data) {
      const now = fresh.get(slip.user_id);
      if (!now) continue;
      const before = attendanceEffect(
        slip.lines.map((line) => ({
          kind: line.kind,
          autoAmount: line.auto_amount,
          attendance: line.attendance,
        })),
      );
      const after = attendanceEffect(computeSlip(rules.data, now).lines);
      const delta = after - before - (done.get(slip.user_id) ?? 0);
      if (delta === 0) continue;
      const list = result.get(slip.user_id) ?? [];
      list.push({
        periodId: period.id,
        label: periodTitle(period.year, period.month),
        amount: delta,
      });
      result.set(slip.user_id, list);
    }
  }
  return result;
}

function payloadOf(inputs: DraftInputs, result: DraftResult) {
  return {
    user_id: inputs.userId,
    full_name: inputs.fullName,
    nip: inputs.nip,
    position_name: inputs.positionName,
    ptkp_status: inputs.ptkpStatus,
    ter_category: inputs.terCategory,
    bank_name: inputs.bank?.name ?? null,
    bank_account_number: inputs.bank?.accountNumber ?? null,
    bank_account_name: inputs.bank?.accountName || null,
    inputs,
    facts: result.facts,
    gross: result.gross,
    deductions: result.deductions,
    net: result.net,
    employer_contributions: result.employerContributions,
    tax_gross: result.taxGross,
    tax_pension: result.taxPension,
    pph21: result.pph21,
    warnings: result.warnings,
    lines: result.lines.map((line) => ({
      code: line.code,
      kind: line.kind,
      label: line.label,
      source: line.source,
      amount: line.amount,
      auto_amount: line.autoAmount,
      note: line.note,
      taxable: line.taxable,
      attendance: line.attendance,
      sort_order: line.sortOrder,
    })),
  };
}

export async function calculatePeriod(
  supabase: Client,
  actor: string,
  year: number,
  month: number,
): Promise<string> {
  const base = await loadPayrollBase(supabase);
  const period = periodOf(base, year, month);
  if (period.startsOn > toJakartaDateString(new Date()))
    throw new ActionError("Draf gaji baru bisa dibuat setelah periode dimulai.");
  const rules = rulesOf(base, month, period.endsOn);
  const existing = await supabase
    .from("payroll_periods")
    .select(
      "id, slips:payroll_slips(user_id, lines:payroll_lines(code, kind, label, amount, auto_amount, note, taxable, attendance))",
    )
    .eq("year", year)
    .eq("month", month)
    .maybeSingle();
  if (existing.error) throw new Error(`Draf lama gagal dimuat: ${existing.error.message}`);
  const edits = new Map<string, LineEdit[]>();
  for (const slip of existing.data?.slips ?? [])
    edits.set(
      slip.user_id,
      slip.lines.map(editOf).filter((edit): edit is LineEdit => edit !== null),
    );
  const [list, adjustments] = await Promise.all([
    inputsOf(supabase, period.startsOn, period.endsOn, year),
    adjustmentsBefore(supabase, period.startsOn),
  ]);
  const slips = list.map((item) => {
    const inputs = { ...item, adjustments: adjustments.get(item.userId) ?? [] };
    return payloadOf(inputs, computeSlip(rules, inputs, edits.get(item.userId) ?? []));
  });
  const { data, error } = await createSupabaseAdminClient().rpc("save_payroll_period", {
    p_actor: actor,
    p_year: year,
    p_month: month,
    p_starts_on: period.startsOn,
    p_ends_on: period.endsOn,
    p_pay_on: period.payOn,
    p_rules: rules as unknown as Json,
    p_slips: slips as unknown as Json,
  });
  if (error) throw dbError(error, "Draf gaji gagal disimpan");
  return z.uuid().parse(data);
}

export async function recalculateSlip(
  supabase: Client,
  actor: string,
  slipId: string,
  change: (edits: LineEdit[], lines: StoredLine[]) => LineEdit[],
): Promise<void> {
  const { data: slip, error } = await supabase
    .from("payroll_slips")
    .select(
      "id, inputs, period:payroll_periods!payroll_slips_period_id_fkey(status, rules), lines:payroll_lines(code, kind, label, amount, auto_amount, note, taxable, attendance)",
    )
    .eq("id", slipId)
    .maybeSingle();
  if (error) throw new Error(`Slip gaji gagal dimuat: ${error.message}`);
  if (!slip) throw new ActionError("Slip gaji tidak ditemukan.");
  if (slip.period.status !== "draf") throw new ActionError("Slip gaji sudah dikunci.");
  const inputs = draftInputsSchema.parse(slip.inputs);
  const rules = draftRulesSchema.parse(slip.period.rules);
  const current = slip.lines.map(editOf).filter((edit): edit is LineEdit => edit !== null);
  const result = computeSlip(rules, inputs, change(current, slip.lines));
  const saved = await createSupabaseAdminClient().rpc("save_payroll_slip", {
    p_actor: actor,
    p_slip: slipId,
    p_data: payloadOf(inputs, result) as unknown as Json,
  });
  if (saved.error) throw dbError(saved.error, "Slip gaji gagal disimpan");
}
