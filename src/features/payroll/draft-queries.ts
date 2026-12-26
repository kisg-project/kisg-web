import "server-only";
import { toJakartaDateString } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadPayrollBase, periodOf } from "./draft";
import { draftFactsSchema } from "./schemas";
import type { PayrollDrafts, PayrollPeriod, PayrollPeriodOption, PayrollSlip } from "./types";
import { periodTitle, previousMonth } from "./utils";

function nextMonth(year: number, month: number) {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export async function getPayrollDrafts(key: string | undefined): Promise<PayrollDrafts> {
  const supabase = await createSupabaseServerClient();
  const today = toJakartaDateString(new Date());
  const [base, periods] = await Promise.all([
    loadPayrollBase(supabase),
    supabase
      .from("payroll_periods")
      .select("id, year, month, starts_on, ends_on, pay_on, status, calculated_at")
      .order("starts_on", { ascending: false }),
  ]);
  if (periods.error) throw new Error(`Periode gaji gagal dimuat: ${periods.error.message}`);
  const list: PayrollPeriod[] = periods.data.map((row) => ({
    id: row.id,
    year: row.year,
    month: row.month,
    title: periodTitle(row.year, row.month),
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    payOn: row.pay_on,
    status: row.status,
    calculatedAt: row.calculated_at,
  }));

  const options: PayrollPeriodOption[] = [];
  const latest = list[0];
  let cursor = latest
    ? nextMonth(latest.year, latest.month)
    : previousMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  if (!latest)
    for (let step = 0; step < 11; step += 1) cursor = previousMonth(cursor.year, cursor.month);
  for (let step = 0; step < 24; step += 1) {
    const option = periodOf(base, cursor.year, cursor.month);
    if (option.startsOn > today) break;
    if (!latest || option.startsOn > latest.endsOn) options.push(option);
    cursor = nextMonth(cursor.year, cursor.month);
  }
  options.reverse();

  const chosen =
    list.find(
      (period) => `${String(period.year)}-${String(period.month).padStart(2, "0")}` === key,
    ) ?? latest;
  if (!chosen) return { periods: list, selected: null, options };

  const slips = await supabase
    .from("payroll_slips")
    .select(
      "id, user_id, full_name, nip, position_name, ptkp_status, ter_category, bank_name, bank_account_number, bank_account_name, gross, deductions, net, employer_contributions, tax_gross, pph21, warnings, facts, lines:payroll_lines(code, kind, label, source, amount, auto_amount, note, taxable, sort_order)",
    )
    .eq("period_id", chosen.id)
    .order("full_name");
  if (slips.error) throw new Error(`Slip gaji gagal dimuat: ${slips.error.message}`);
  const rows: PayrollSlip[] = slips.data.map((row) => {
    const facts = draftFactsSchema.safeParse(row.facts);
    return {
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      nip: row.nip,
      positionName: row.position_name,
      ptkpStatus: row.ptkp_status,
      terCategory: row.ter_category,
      bank:
        row.bank_name && row.bank_account_number
          ? {
              name: row.bank_name,
              accountNumber: row.bank_account_number,
              accountName: row.bank_account_name ?? "",
            }
          : null,
      gross: row.gross,
      deductions: row.deductions,
      net: row.net,
      employerContributions: row.employer_contributions,
      taxGross: row.tax_gross,
      pph21: row.pph21,
      warnings: row.warnings,
      facts: facts.success ? facts.data : null,
      lines: [...row.lines]
        .sort(
          (left, right) =>
            left.sort_order - right.sort_order || left.code.localeCompare(right.code),
        )
        .map((line) => ({
          code: line.code,
          kind: line.kind,
          label: line.label,
          source: line.source,
          amount: line.amount,
          autoAmount: line.auto_amount,
          note: line.note,
          taxable: line.taxable,
        })),
    };
  });
  return {
    periods: list,
    selected: {
      ...chosen,
      slips: rows,
      editable: chosen.status === "draf",
      latest: chosen.id === latest?.id,
    },
    options,
  };
}
