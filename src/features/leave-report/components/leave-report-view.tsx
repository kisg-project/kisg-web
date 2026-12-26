"use client";

import { useRouter } from "next/navigation";
import {
  CalendarRemove01Icon,
  Money03Icon,
  TaskDone01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { ExportButtons } from "@/components/shared/export-buttons";
import { Choice } from "@/components/shared/form-bits";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { toast } from "@/components/shared/toast";
import { formatRupiah, hoursLabel, minutesLabel } from "@/lib/format";
import { exportLeaveReportAction } from "../actions";
import type { LeaveReport, ReportRecap } from "../types";
import { recapOf, reportTotals } from "../utils";

const days = (value: number) => `${String(Math.round(value * 10) / 10).replace(".", ",")} hari`;

function facts(row: ReportRecap): string[] {
  return [
    row.leaveDays > 0 ? `Cuti ${days(row.leaveDays)}` : null,
    row.permitDays > 0 ? `Izin dan sakit ${days(row.permitDays)}` : null,
    row.unpaidDays > 0 ? `Tanpa upah ${days(row.unpaidDays)}` : null,
    row.overtimeCount > 0
      ? `Lembur ${String(row.overtimeCount)} kali, dibayar ${minutesLabel(row.paidMinutes)}, setara ${hoursLabel(row.weightedHours)}`
      : null,
  ].filter((value): value is string => value !== null);
}

export function LeaveReportView({
  report,
  months,
}: {
  report: LeaveReport;
  months: readonly { value: string; label: string }[];
}) {
  const router = useRouter();
  const recap = recapOf(report);
  const totals = reportTotals(recap);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <Choice
            id="laporan-cuti-bulan"
            label="Bulan"
            value={report.month}
            options={months}
            onChange={(value) => {
              router.push(`/portal/cuti/laporan?bulan=${value}`);
            }}
          />
        </div>
        <ExportButtons
          label="laporan cuti dan lembur"
          onExport={async (format) => {
            const result = await exportLeaveReportAction({ month: report.month, format });
            if (!result.data) {
              toast.error(result.serverError ?? "Laporan belum bisa diunduh. Coba lagi.");
              return undefined;
            }
            return result.data;
          }}
        />
      </div>
      <StatStrip columns={4} aria-label="Ringkasan laporan" role="group">
        <StatCard icon={UserGroupIcon} tone="blue" label="Karyawan" value={String(recap.length)} />
        <StatCard
          icon={CalendarRemove01Icon}
          tone="orange"
          label="Hari cuti dan izin"
          value={days(totals.leaveDays + totals.permitDays + totals.unpaidDays)}
        />
        <StatCard
          icon={TaskDone01Icon}
          tone="violet"
          label="Lembur dibayar"
          value={minutesLabel(totals.paidMinutes)}
        />
        {report.seesWages ? (
          <StatCard
            icon={Money03Icon}
            tone="green"
            label="Upah lembur"
            value={formatRupiah(totals.amount)}
          />
        ) : (
          <StatCard
            icon={Money03Icon}
            tone="green"
            label="Jam setara"
            value={hoursLabel(totals.weightedHours)}
          />
        )}
      </StatStrip>
      {recap.length === 0 ? (
        <EmptyState
          title="Tidak ada cuti, izin, atau lembur di bulan ini."
          description="Pilih bulan lain di atas."
        />
      ) : (
        <ul
          aria-label="Rekap per karyawan"
          className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          {recap.map((row) => (
            <li
              key={row.userId}
              aria-label={`Rekap ${row.fullName}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span className="grid min-w-0 gap-0.5 text-xs">
                <span className="text-[0.8125rem] font-semibold">
                  {row.nip ? `${row.fullName}, ${row.nip}` : row.fullName}
                </span>
                {facts(row).map((fact) => (
                  <span key={fact} className="text-muted-foreground">
                    {fact}
                  </span>
                ))}
              </span>
              {report.seesWages && row.amount !== null ? (
                <span className="text-xs font-medium tabular-nums">{formatRupiah(row.amount)}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
