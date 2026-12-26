import { LEAVE_HALF_LABEL } from "@/config/leave";
import { OVERTIME_DAY_KIND_LABEL } from "@/config/overtime";
import type { ExportColumn, ExportReport, ExportValue } from "@/lib/export/format";
import type { LeaveReport, ReportLeave, ReportRecap } from "./types";

export function monthRange(month: string): { from: string; to: string; label: string } {
  const [year = 2000, index = 1] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  const label = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, index - 1, 1)));
  return {
    from: `${month}-01`,
    to: `${month}-${String(last).padStart(2, "0")}`,
    label,
  };
}

export type LeaveGroup = "cuti" | "izin" | "tanpa_upah";

export function leaveGroup(item: Pick<ReportLeave, "paid" | "usesBalance">): LeaveGroup {
  if (!item.paid) return "tanpa_upah";
  return item.usesBalance ? "cuti" : "izin";
}

export function recapOf(report: LeaveReport): ReportRecap[] {
  const rows = new Map<string, ReportRecap>();
  const rowOf = (person: { userId: string; fullName: string; nip: string | null }) => {
    const existing = rows.get(person.userId);
    if (existing) return existing;
    const created: ReportRecap = {
      userId: person.userId,
      fullName: person.fullName,
      nip: person.nip,
      leaveDays: 0,
      permitDays: 0,
      unpaidDays: 0,
      overtimeCount: 0,
      paidMinutes: 0,
      weightedHours: 0,
      amount: null,
    };
    rows.set(person.userId, created);
    return created;
  };
  for (const item of report.leaves) {
    const row = rowOf(item);
    const group = leaveGroup(item);
    if (group === "cuti") row.leaveDays += item.periodDays;
    else if (group === "izin") row.permitDays += item.periodDays;
    else row.unpaidDays += item.periodDays;
  }
  for (const item of report.overtime) {
    const row = rowOf(item);
    row.overtimeCount += 1;
    row.paidMinutes += item.paidMinutes;
    row.weightedHours = Math.round((row.weightedHours + item.weightedHours) * 100) / 100;
    if (item.amount !== null) row.amount = (row.amount ?? 0) + item.amount;
  }
  return [...rows.values()].toSorted((a, b) => a.fullName.localeCompare(b.fullName, "id"));
}

export function reportTotals(recap: readonly ReportRecap[]) {
  return recap.reduce(
    (sum, row) => ({
      leaveDays: sum.leaveDays + row.leaveDays,
      permitDays: sum.permitDays + row.permitDays,
      unpaidDays: sum.unpaidDays + row.unpaidDays,
      overtimeCount: sum.overtimeCount + row.overtimeCount,
      paidMinutes: sum.paidMinutes + row.paidMinutes,
      weightedHours: Math.round((sum.weightedHours + row.weightedHours) * 100) / 100,
      amount: sum.amount + (row.amount ?? 0),
    }),
    {
      leaveDays: 0,
      permitDays: 0,
      unpaidDays: 0,
      overtimeCount: 0,
      paidMinutes: 0,
      weightedHours: 0,
      amount: 0,
    },
  );
}

const clock = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jakarta",
});

const hours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

export function leaveReportExport(report: LeaveReport, generatedAt: string): ExportReport {
  const recap = recapOf(report);
  const totals = reportTotals(recap);
  const wage = report.seesWages;
  const recapColumns: ExportColumn[] = [
    { header: "Nama", kind: "text" },
    { header: "NIP", kind: "text" },
    { header: "Cuti (hari)", kind: "decimal" },
    { header: "Izin dan sakit (hari)", kind: "decimal" },
    { header: "Tanpa upah (hari)", kind: "decimal" },
    { header: "Lembur (kali)", kind: "number" },
    { header: "Lembur dibayar (jam)", kind: "score" },
    { header: "Jam setara", kind: "score" },
    ...(wage ? [{ header: "Upah lembur", kind: "rupiah" } as const] : []),
  ];
  const overtimeColumns: ExportColumn[] = [
    { header: "Nomor", kind: "text" },
    { header: "Nama", kind: "text" },
    { header: "Tanggal", kind: "date" },
    { header: "Jam (WIB)", kind: "center" },
    { header: "Jenis hari", kind: "center" },
    { header: "Rencana (jam)", kind: "score" },
    { header: "Realisasi (jam)", kind: "score" },
    { header: "Dibayar (jam)", kind: "score" },
    { header: "Jam setara", kind: "score" },
    ...(wage ? [{ header: "Upah lembur", kind: "rupiah" } as const] : []),
  ];
  const leaves = report.leaves.toSorted(
    (a, b) => a.startsOn.localeCompare(b.startsOn) || a.number.localeCompare(b.number),
  );
  const overtime = report.overtime.toSorted(
    (a, b) => a.startsAt.localeCompare(b.startsAt) || a.number.localeCompare(b.number),
  );
  const money = (value: number | null): ExportValue[] => (wage ? [value] : []);
  return {
    fileName: `laporan cuti dan lembur ${report.month}`,
    title: "Laporan cuti, izin, dan lembur",
    period: report.label,
    generatedAt,
    sheets: [
      {
        name: "Rekap",
        title: "Rekap per karyawan",
        columns: recapColumns,
        rows: recap.map((row) => [
          row.fullName,
          row.nip,
          row.leaveDays,
          row.permitDays,
          row.unpaidDays,
          row.overtimeCount,
          hours(row.paidMinutes),
          row.weightedHours,
          ...money(row.amount),
        ]),
        totals: [
          "Total",
          null,
          totals.leaveDays,
          totals.permitDays,
          totals.unpaidDays,
          totals.overtimeCount,
          hours(totals.paidMinutes),
          totals.weightedHours,
          ...money(totals.amount),
        ],
      },
      {
        name: "Cuti dan izin",
        title: "Cuti dan izin yang disetujui",
        columns: [
          { header: "Nomor", kind: "text" },
          { header: "Nama", kind: "text" },
          { header: "Jenis", kind: "text" },
          { header: "Mulai", kind: "date" },
          { header: "Selesai", kind: "date" },
          { header: "Keterangan", kind: "center" },
          { header: "Hari di periode", kind: "decimal" },
        ],
        rows: leaves.map((item) => [
          item.number,
          item.fullName,
          item.typeName,
          item.startsOn,
          item.endsOn,
          item.half ? LEAVE_HALF_LABEL[item.half] : "Sehari penuh",
          item.periodDays,
        ]),
        totals: [
          "Total",
          null,
          null,
          null,
          null,
          null,
          leaves.reduce((sum, item) => sum + item.periodDays, 0),
        ],
      },
      {
        name: "Lembur",
        title: "Lembur yang disetujui",
        columns: overtimeColumns,
        rows: overtime.map((item) => [
          item.number,
          item.fullName,
          item.workDate,
          `${clock.format(new Date(item.startsAt))} sampai ${clock.format(new Date(item.endsAt))}`,
          OVERTIME_DAY_KIND_LABEL[item.dayKind],
          hours(item.minutes),
          item.actualMinutes === null ? null : hours(item.actualMinutes),
          hours(item.paidMinutes),
          item.weightedHours,
          ...money(item.amount),
        ]),
        totals: [
          "Total",
          null,
          null,
          null,
          null,
          hours(overtime.reduce((sum, item) => sum + item.minutes, 0)),
          null,
          hours(totals.paidMinutes),
          totals.weightedHours,
          ...money(totals.amount),
        ],
      },
    ],
  };
}
