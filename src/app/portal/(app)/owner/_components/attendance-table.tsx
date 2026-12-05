import Link from "next/link";
import { ArrowRight01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { Pill, Widget, WidgetLink } from "./widget";

export interface AttendanceRow {
  id: string;
  name: string;
  scheduled: boolean;
  present: boolean;
  late: number;
  outside: boolean;
}

const LIMIT = 6;

export function needsAttention(row: AttendanceRow): boolean {
  return (row.scheduled && !row.present) || row.late > 0 || row.outside;
}

function reason(row: AttendanceRow): {
  text: string;
  pill: string;
  tone: "gray" | "orange" | "blue";
} {
  if (!row.present)
    return { text: "Jadwal masuk, belum clock in", pill: "Belum absen", tone: "gray" };
  if (row.outside)
    return { text: "Absen di luar titik absensi", pill: "Di luar lokasi", tone: "blue" };
  return { text: `Terlambat ${String(row.late)} menit`, pill: "Terlambat", tone: "orange" };
}

export function AttendanceTable({
  rows,
  className,
}: {
  rows: AttendanceRow[];
  className?: string;
}) {
  const rank = (row: AttendanceRow) => (row.outside ? 0 : row.present ? 1 : 2);
  const flagged = rows
    .filter(needsAttention)
    .sort((a, b) => rank(a) - rank(b) || b.late - a.late || a.name.localeCompare(b.name, "id"));
  const shown = flagged.slice(0, LIMIT);
  return (
    <Widget
      id="widget-perlu-perhatian"
      title="Perlu perhatian"
      className={className}
      action={<WidgetLink href="/portal/owner/absensi">Lihat semua</WidgetLink>}
    >
      {shown.length === 0 ? (
        <EmptyState
          icon={CheckmarkCircle02Icon}
          title="Tidak ada yang perlu diperhatikan"
          description="Karyawan yang dijadwalkan hari ini sudah hadir tepat waktu."
          className="py-4"
        />
      ) : (
        <ul aria-label="Karyawan perlu perhatian" className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {shown.map((row) => {
            const info = reason(row);
            return (
              <li key={row.id} className="min-w-0">
                <Link
                  href="/portal/owner/absensi"
                  className="group flex min-h-14 items-center gap-2.5 rounded-lg border border-(--line-strong) px-3 py-2 transition-colors hover:bg-(--band-soft)"
                >
                  <Avatar src={null} name={row.name} className="size-8 text-[0.6875rem]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-semibold">
                      {row.name}
                    </span>
                    <span className="block truncate text-[0.6875rem] text-muted-foreground">
                      {info.text}
                    </span>
                  </span>
                  <Pill tone={info.tone}>{info.pill}</Pill>
                  <Icon
                    icon={ArrowRight01Icon}
                    aria-hidden="true"
                    className="arrow-nudge size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {flagged.length > LIMIT ? (
        <p className="text-xs text-muted-foreground">
          {`${String(flagged.length - LIMIT)} karyawan lain di halaman Kehadiran.`}
        </p>
      ) : null}
    </Widget>
  );
}
