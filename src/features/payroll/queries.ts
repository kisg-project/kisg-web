import "server-only";
import type { PtkpStatus } from "@/config/payroll";
import { toJakartaDateString } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { EmployeeComponent, PayrollEmployee, PayrollSettings, PayrollSetup } from "./types";

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const EXCLUDED_ROLES = ["cms", "agen"] as const;

export function settingsFromRow(s: Tables<"payroll_settings">): PayrollSettings {
  return {
    periodStartDay: s.period_start_day,
    payDay: s.pay_day,
    payNextMonth: s.pay_next_month,
    deductLate: s.deduct_late,
    lateMode: s.late_mode,
    lateAmount: s.late_amount,
    deductEarlyLeave: s.deduct_early_leave,
    halfDayMinutes: s.half_day_minutes,
    deductAbsent: s.deduct_absent,
    forgotClockOutPresent: s.forgot_clock_out_present,
    maxDeductionPercent: s.max_deduction_percent,
    lateReminderCount: s.late_reminder_count,
    bpjsEnabled: s.bpjs_enabled,
    pph21Enabled: s.pph21_enabled,
    jobCostPercent: s.job_cost_percent,
    jobCostAnnualMax: s.job_cost_annual_max,
    dailyFreeMax: s.daily_free_max,
    dailyRate: s.daily_rate,
    dailyMax: s.daily_max,
  };
}

export async function getPayrollSetup(): Promise<PayrollSetup> {
  const today = toJakartaDateString(new Date());
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const [settings, components, employeeComponents, employeeSettings, bpjs, ptkp, brackets] =
    await Promise.all([
      supabase.from("payroll_settings").select("*").maybeSingle(),
      supabase
        .from("payroll_components")
        .select(
          "id, system_key, name, kind, calc, default_amount, default_percent, taxable, bpjs_base, overtime_base",
        )
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("payroll_employee_components")
        .select(
          "id, user_id, component_id, amount, percent, effective_from, effective_to, note, component:payroll_components!payroll_employee_components_component_id_fkey(name, kind, calc, is_active)",
        )
        .order("effective_from", { ascending: false }),
      supabase.from("payroll_employee_settings").select("*"),
      supabase
        .from("bpjs_rates")
        .select("id, program, employer_percent, employee_percent, wage_cap, effective_from, note")
        .order("effective_from", { ascending: false }),
      supabase.from("pph21_ptkp").select("status, annual_amount, category").order("status"),
      supabase
        .from("pph21_brackets")
        .select("id, scheme, lower_bound, upper_bound, rate")
        .order("lower_bound"),
    ]);
  fail("Aturan gaji", settings.error);
  fail("Komponen gaji", components.error);
  fail("Komponen karyawan", employeeComponents.error);
  fail("Pajak dan BPJS karyawan", employeeSettings.error);
  fail("Tarif BPJS", bpjs.error);
  fail("PTKP", ptkp.error);
  fail("Tarif PPh 21", brackets.error);
  if (!settings.data) throw new Error("Aturan gaji gagal dimuat: data kosong.");

  const [people, excluded, contracts, sensitive] = await Promise.all([
    admin
      .from("employee_profiles")
      .select(
        "user_id, nip, employment_status, profile:profiles!employee_profiles_user_id_fkey(full_name, email, is_active, deleted_at)",
      ),
    admin.from("user_roles").select("user_id").in("role", EXCLUDED_ROLES),
    admin
      .from("employment_contracts")
      .select("user_id, number, base_salary, fixed_allowance, starts_on, ends_on")
      .in("status", ["berlaku", "diganti"])
      .lte("starts_on", today)
      .order("starts_on", { ascending: false }),
    admin
      .from("employee_sensitive")
      .select("user_id, npwp, bank_name, bank_account_number, bank_account_name"),
  ]);
  fail("Karyawan", people.error);
  fail("Role karyawan", excluded.error);
  fail("Kontrak kerja", contracts.error);
  fail("Data rekening", sensitive.error);

  const skip = new Set((excluded.data ?? []).map((row) => row.user_id));
  const contractOf = new Map<string, NonNullable<PayrollEmployee["contract"]>>();
  for (const row of contracts.data ?? []) {
    if (contractOf.has(row.user_id) || (row.ends_on !== null && row.ends_on < today)) continue;
    contractOf.set(row.user_id, {
      number: row.number,
      baseSalary: row.base_salary,
      fixedAllowance: row.fixed_allowance,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
    });
  }
  const sensitiveOf = new Map((sensitive.data ?? []).map((row) => [row.user_id, row]));
  const settingsOf = new Map((employeeSettings.data ?? []).map((row) => [row.user_id, row]));
  const historyOf = new Map<string, EmployeeComponent[]>();
  for (const row of employeeComponents.data ?? []) {
    const list = historyOf.get(row.user_id) ?? [];
    list.push({
      id: row.id,
      componentId: row.component_id,
      name: row.component.name,
      kind: row.component.kind,
      calc: row.component.calc,
      amount: row.amount,
      percent: row.percent,
      effectiveFrom: row.effective_from,
      effectiveTo: row.effective_to,
      note: row.note,
    });
    historyOf.set(row.user_id, list);
  }

  const employees: PayrollEmployee[] = (people.data ?? [])
    .filter(
      (row) => row.profile.is_active && row.profile.deleted_at === null && !skip.has(row.user_id),
    )
    .map((row) => {
      const bank = sensitiveOf.get(row.user_id);
      const saved = settingsOf.get(row.user_id);
      const history = historyOf.get(row.user_id) ?? [];
      return {
        userId: row.user_id,
        fullName: row.profile.full_name || row.profile.email,
        nip: row.nip,
        employmentStatus: row.employment_status,
        contract: contractOf.get(row.user_id) ?? null,
        bank:
          bank?.bank_name && bank.bank_account_number
            ? {
                name: bank.bank_name,
                accountNumber: bank.bank_account_number,
                accountName: bank.bank_account_name ?? "",
              }
            : null,
        hasNpwp: Boolean(bank?.npwp),
        settings: {
          ptkpStatus: (saved?.ptkp_status ?? "TK/0") as PtkpStatus,
          pph21: saved?.pph21 ?? true,
          bpjsKesehatan: saved?.bpjs_kesehatan ?? true,
          bpjsJht: saved?.bpjs_jht ?? true,
          bpjsJp: saved?.bpjs_jp ?? true,
          bpjsJkkJkm: saved?.bpjs_jkk_jkm ?? true,
          saved: Boolean(saved),
        },
        components: history.filter(
          (item) => item.effectiveTo === null || item.effectiveTo >= today,
        ),
        history,
      };
    })
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "id"));

  return {
    today,
    settings: settingsFromRow(settings.data),
    components: (components.data ?? []).map((row) => ({
      id: row.id,
      systemKey: row.system_key,
      name: row.name,
      kind: row.kind,
      calc: row.calc,
      defaultAmount: row.default_amount,
      defaultPercent: row.default_percent,
      taxable: row.taxable,
      bpjsBase: row.bpjs_base,
      overtimeBase: row.overtime_base,
    })),
    employees,
    bpjsRates: (bpjs.data ?? []).map((row) => ({
      id: row.id,
      program: row.program,
      employerPercent: row.employer_percent,
      employeePercent: row.employee_percent,
      wageCap: row.wage_cap,
      effectiveFrom: row.effective_from,
      note: row.note,
    })),
    ptkp: (ptkp.data ?? []).map((row) => ({
      status: row.status as PtkpStatus,
      annualAmount: row.annual_amount,
      category: row.category,
    })),
    brackets: (brackets.data ?? []).map((row) => ({
      id: row.id,
      scheme: row.scheme,
      lowerBound: row.lower_bound,
      upperBound: row.upper_bound,
      rate: row.rate,
    })),
  };
}
