import { LEAD_SOURCE_LABEL, type LeadSource } from "@/config/crm";

export const PERIOD_PRESETS = [
  ["bulan-ini", "Bulan ini"],
  ["bulan-lalu", "Bulan lalu"],
  ["3-bulan", "3 bulan terakhir"],
  ["6-bulan", "6 bulan terakhir"],
  ["tahun-ini", "Tahun ini"],
] as const;

export type ReportPeriod = { key: string; from: string; to: string; label: string };

const DAY_MS = 86_400_000;
const MONTH_DAYS = 30.4375;
const decimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function parts(date: string): [number, number, number] {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return [year, month, day];
}

function iso(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

function shiftMonth(year: number, month: number, by: number): [number, number] {
  const date = new Date(Date.UTC(year, month - 1 + by, 1));
  return [date.getUTCFullYear(), date.getUTCMonth() + 1];
}

export function monthLabel(month: string): string {
  const [year, value] = parts(`${month}-01`);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, value - 1, 1)));
}

export function recentMonths(today: string, count: number): string[] {
  const [year, month] = parts(today);
  return Array.from({ length: count }, (_, index) => {
    const [y, m] = shiftMonth(year, month, -index);
    return `${String(y)}-${pad(m)}`;
  });
}

export function resolvePeriod(value: string | undefined, today: string): ReportPeriod {
  const [year, month] = parts(today);
  const preset = PERIOD_PRESETS.find(([key]) => key === value);
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "")) {
    const [y, m] = parts(`${value ?? ""}-01`);
    const from = iso(y, m, 1);
    if (from <= today) {
      const end = iso(y, m + 1, 0);
      return {
        key: value ?? "",
        from,
        to: end > today ? today : end,
        label: monthLabel(value ?? ""),
      };
    }
  }
  const key = preset?.[0] ?? "bulan-ini";
  if (key === "bulan-lalu") {
    const [y, m] = shiftMonth(year, month, -1);
    return {
      key,
      from: iso(y, m, 1),
      to: iso(y, m + 1, 0),
      label: monthLabel(`${String(y)}-${pad(m)}`),
    };
  }
  if (key === "3-bulan" || key === "6-bulan") {
    const [y, m] = shiftMonth(year, month, key === "3-bulan" ? -2 : -5);
    return {
      key,
      from: iso(y, m, 1),
      to: today,
      label: key === "3-bulan" ? "3 bulan terakhir" : "6 bulan terakhir",
    };
  }
  if (key === "tahun-ini") {
    return { key, from: iso(year, 1, 1), to: today, label: `Tahun ${String(year)}` };
  }
  return {
    key: "bulan-ini",
    from: iso(year, month, 1),
    to: today,
    label: monthLabel(today.slice(0, 7)),
  };
}

export function percent(part: number, whole: number): number | null {
  return whole > 0 ? (part / whole) * 100 : null;
}

export function formatPercent(value: number | null): string {
  return value === null ? "-" : `${decimal.format(value)}%`;
}

export function perItem(total: number, count: number): number | null {
  return count > 0 && total > 0 ? Math.round(total / count) : null;
}

export function formatMinutes(value: number | null): string {
  if (value === null) return "-";
  const total = Math.round(value);
  if (total < 60) return `${String(total)} menit`;
  if (total < 1440) {
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return rest > 0 ? `${String(hours)} jam ${String(rest)} menit` : `${String(hours)} jam`;
  }
  return `${decimal.format(total / 1440)} hari`;
}

export function periodMonths(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  const days = (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS + 1;
  return Math.max(days, 1) / MONTH_DAYS;
}

export function salesPace(sold: number, from: string, to: string): number {
  return sold / periodMonths(from, to);
}

export function monthsOfStock(available: number, pace: number): number | null {
  if (available === 0) return 0;
  return pace > 0 ? available / pace : null;
}

export function formatDecimal(value: number): string {
  return decimal.format(value);
}

export function spendTitle(spend: {
  month: string;
  projectName: string | null;
  source: LeadSource | null;
}): string {
  return `${spend.source ? LEAD_SOURCE_LABEL[spend.source] : "Umum"}, ${spend.projectName ?? "semua proyek"}, ${monthLabel(spend.month)}`;
}

export interface LandingReportGroup<T> {
  landingPageId: string;
  title: string;
  slug: string;
  projectName: string;
  visits: number;
  visitors: number;
  leads: number;
  closings: number;
  variants: T[];
}

export function groupLandingReport<
  T extends {
    landingPageId: string;
    title: string;
    slug: string;
    projectName: string;
    visits: number;
    visitors: number;
    leads: number;
    closings: number;
  },
>(rows: readonly T[]): LandingReportGroup<T>[] {
  const groups = new Map<string, LandingReportGroup<T>>();
  for (const row of rows) {
    const group = groups.get(row.landingPageId) ?? {
      landingPageId: row.landingPageId,
      title: row.title,
      slug: row.slug,
      projectName: row.projectName,
      visits: 0,
      visitors: 0,
      leads: 0,
      closings: 0,
      variants: [],
    };
    group.visits += row.visits;
    group.visitors += row.visitors;
    group.leads += row.leads;
    group.closings += row.closings;
    group.variants.push(row);
    groups.set(row.landingPageId, group);
  }
  return [...groups.values()].sort(
    (a, b) => b.leads - a.leads || b.visitors - a.visitors || a.title.localeCompare(b.title),
  );
}
