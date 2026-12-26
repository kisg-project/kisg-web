import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatMonth, toJakartaDateString } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PayrollLoan, PayrollLoans } from "./types";
import { periodTitle } from "./utils";

type Client = SupabaseClient<Database>;

const LOAN_FIELDS =
  "id, number, user_id, amount, installment, start_month, purpose, status, created_at, decided_at, decision_note, closed_at, close_note";

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

async function loadLoans(client: Client, ids: readonly string[] | null): Promise<PayrollLoan[]> {
  const query = client.from("employee_loans").select(LOAN_FIELDS);
  const { data, error } = await (ids
    ? query.in("id", [...ids])
    : query.order("created_at", { ascending: false }).limit(300));
  fail("Kasbon", error);
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const [people, lines] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...new Set(rows.map((row) => row.user_id))]),
    admin
      .from("payroll_lines")
      .select(
        "code, amount, slip:payroll_slips!payroll_lines_slip_id_fkey(period:payroll_periods!payroll_slips_period_id_fkey(year, month, starts_on))",
      )
      .in(
        "code",
        rows.map((row) => `kasbon:${row.id}`),
      ),
  ]);
  fail("Nama karyawan", people.error);
  fail("Potongan kasbon", lines.error);
  const nameOf = new Map(
    (people.data ?? []).map((person) => [person.id, person.full_name || person.email]),
  );
  return rows.map((row) => {
    const deductions = (lines.data ?? [])
      .filter((line) => line.code === `kasbon:${row.id}` && line.amount > 0)
      .sort((left, right) => left.slip.period.starts_on.localeCompare(right.slip.period.starts_on))
      .map((line) => ({
        periodTitle: periodTitle(line.slip.period.year, line.slip.period.month),
        amount: line.amount,
      }));
    const deducted = deductions.reduce((total, item) => total + item.amount, 0);
    return {
      id: row.id,
      number: row.number,
      userId: row.user_id,
      fullName: nameOf.get(row.user_id) ?? "Karyawan",
      amount: row.amount,
      installment: row.installment,
      startMonth: row.start_month,
      purpose: row.purpose,
      status: row.status,
      deducted,
      remaining: Math.max(row.amount - deducted, 0),
      deductions,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
      decisionNote: row.decision_note,
      closedAt: row.closed_at,
      closeNote: row.close_note,
    };
  });
}

function shiftMonth(value: string, step: number): string {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7)) - 1 + step;
  const date = new Date(Date.UTC(year, month, 1));
  return date.toISOString().slice(0, 10);
}

export async function getPayrollLoans(): Promise<PayrollLoans> {
  const supabase = await createSupabaseServerClient();
  const current = `${toJakartaDateString(new Date()).slice(0, 7)}-01`;
  const [loans, periods] = await Promise.all([
    loadLoans(supabase, null),
    supabase.from("payroll_periods").select("year, month, status").neq("status", "draf"),
  ]);
  fail("Periode gaji", periods.error);
  const locked = new Set(
    (periods.data ?? []).map(
      (row) => `${String(row.year)}-${String(row.month).padStart(2, "0")}-01`,
    ),
  );
  const months = Array.from({ length: 14 }, (_, index) => shiftMonth(current, index - 1))
    .filter((value) => !locked.has(value))
    .map((value) => ({ value, label: formatMonth(value) }));
  return { loans, months };
}

export async function getLoansByIds(ids: readonly string[]): Promise<PayrollLoan[]> {
  if (ids.length === 0) return [];
  return loadLoans(createSupabaseAdminClient(), ids);
}
