import { PAYROLL_CALC_LABEL, type BpjsProgram, type Pph21Scheme } from "@/config/payroll";
import { formatRupiah } from "@/lib/format";
import type {
  BpjsRate,
  EmployeeComponent,
  PayrollComponent,
  PayrollSettings,
  Pph21Bracket,
} from "./types";

const percentFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export function percentLabel(value: number): string {
  return `${percentFormatter.format(value)}%`;
}

export function wageOf(contract: { baseSalary: number; fixedAllowance: number } | null): number {
  return contract ? contract.baseSalary + contract.fixedAllowance : 0;
}

export function componentDefaultLabel(component: PayrollComponent): string {
  if (component.systemKey) return "Dari kontrak kerja";
  if (component.calc === "persen_upah")
    return `${percentLabel(component.defaultPercent ?? 0)} dari upah`;
  const amount = formatRupiah(component.defaultAmount);
  return component.calc === "per_hadir" ? `${amount} per hari hadir` : `${amount} per bulan`;
}

export function employeeComponentLabel(
  item: Pick<EmployeeComponent, "calc" | "amount" | "percent">,
): string {
  if (item.calc === "persen_upah") return `${percentLabel(item.percent ?? 0)} dari upah`;
  const amount = formatRupiah(item.amount ?? 0);
  return item.calc === "per_hadir" ? `${amount} per hari hadir` : `${amount} per bulan`;
}

export function componentFacts(component: PayrollComponent): string {
  return [
    PAYROLL_CALC_LABEL[component.calc],
    component.taxable ? "Kena pajak" : "Tidak kena pajak",
    component.bpjsBase ? "Dasar BPJS" : null,
    component.overtimeBase ? "Dasar lembur" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

const pad = (value: number) => String(value).padStart(2, "0");
const iso = (year: number, month: number, day: number) =>
  `${String(year)}-${pad(month)}-${pad(day)}`;
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const shift = (year: number, month: number, delta: number) => {
  const total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
};

export function payrollPeriod(
  settings: Pick<PayrollSettings, "periodStartDay" | "payDay" | "payNextMonth">,
  year: number,
  month: number,
): { start: string; end: string; payOn: string } {
  const end =
    settings.periodStartDay === 1
      ? iso(year, month, lastDay(year, month))
      : iso(year, month, settings.periodStartDay - 1);
  const from = settings.periodStartDay === 1 ? { year, month } : shift(year, month, -1);
  const pay = settings.payNextMonth ? shift(year, month, 1) : { year, month };
  return {
    start: iso(from.year, from.month, settings.periodStartDay),
    end,
    payOn: iso(pay.year, pay.month, Math.min(settings.payDay, lastDay(pay.year, pay.month))),
  };
}

const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function periodTitle(year: number, month: number): string {
  return monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
}

const isoDow = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
};

export function shiftPayDate(
  value: string,
  holidays: ReadonlySet<string>,
  workdays: number[],
): string {
  const days = workdays.length > 0 ? workdays : [1, 2, 3, 4, 5, 6];
  let current = new Date(`${value}T00:00:00Z`);
  for (let step = 0; step < 14; step += 1) {
    const iso = current.toISOString().slice(0, 10);
    if (!holidays.has(iso) && days.includes(isoDow(iso))) return iso;
    current = new Date(current.getTime() - 86_400_000);
  }
  return value;
}

export function previousMonth(year: number, month: number): { year: number; month: number } {
  return shift(year, month, -1);
}

export function bracketsOf(brackets: Pph21Bracket[], scheme: Pph21Scheme): Pph21Bracket[] {
  return brackets
    .filter((item) => item.scheme === scheme)
    .sort((left, right) => left.lowerBound - right.lowerBound);
}

export function bracketRate(
  brackets: Pph21Bracket[],
  scheme: Pph21Scheme,
  amount: number,
): number | null {
  const found = bracketsOf(brackets, scheme).find(
    (item) => amount >= item.lowerBound && (item.upperBound === null || amount <= item.upperBound),
  );
  return found ? found.rate : null;
}

export function bracketGaps(brackets: Pph21Bracket[], scheme: Pph21Scheme): string[] {
  const rows = bracketsOf(brackets, scheme);
  const problems: string[] = [];
  if (rows.length === 0) return ["Tabel masih kosong."];
  const first = rows[0];
  if (first && first.lowerBound !== 0) problems.push(`Lapisan pertama belum mulai dari Rp 0.`);
  rows.forEach((row, index) => {
    const next = rows[index + 1];
    if (!next) {
      if (row.upperBound !== null)
        problems.push(`Lapisan terakhir perlu dibiarkan tanpa batas atas.`);
      return;
    }
    if (row.upperBound === null)
      problems.push(`Lapisan ${formatRupiah(row.lowerBound)} belum punya batas atas.`);
    else if (next.lowerBound !== row.upperBound + 1)
      problems.push(
        `Ada celah antara ${formatRupiah(row.upperBound)} dan ${formatRupiah(next.lowerBound)}.`,
      );
  });
  return problems;
}

export function currentBpjsRates(rates: BpjsRate[], on: string): Map<BpjsProgram, BpjsRate> {
  const result = new Map<BpjsProgram, BpjsRate>();
  for (const rate of [...rates].sort((left, right) =>
    left.effectiveFrom.localeCompare(right.effectiveFrom),
  )) {
    if (rate.effectiveFrom <= on) result.set(rate.program, rate);
  }
  return result;
}

export function dayOptions(): { value: string; label: string }[] {
  return Array.from({ length: 28 }, (_, index) => ({
    value: String(index + 1),
    label: `Tanggal ${String(index + 1)}`,
  }));
}
