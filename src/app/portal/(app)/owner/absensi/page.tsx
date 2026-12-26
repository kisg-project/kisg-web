import type { Metadata } from "next";
import Link from "next/link";
import {
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  CalendarRemove01Icon,
  ClipboardCheckIcon,
  File01Icon,
  Location01Icon,
  SecurityCheckIcon,
  Task01Icon,
  UserCheck01Icon,
  UserGroupIcon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";
import { Avatar } from "@/components/shared/avatar";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { APPROVAL_DECISION_LABEL, verificationPath } from "@/config/approvals";
import { env } from "@/env";
import {
  ClockPlaces,
  ExceptionCard,
  getAttendanceOverview,
  getFaceStatus,
  todayWib,
  type OverviewEmployee,
} from "@/features/attendance";
import { activeCredential } from "@/features/approvals/server";
import { requirePortalUser } from "@/features/auth";
import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Kehadiran" };

const BASE = "/portal/owner/absensi";

function shiftDate(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function pickDate(value: string | string[] | undefined, today: string): string {
  const text = typeof value === "string" ? value : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) return today;
  return text > today ? today : text;
}

const CHIP = {
  warning: {
    tone: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
    dot: "bg-warning-500",
  },
  primary: {
    tone: "bg-info-50 text-info-800 dark:bg-info-950 dark:text-info-200",
    dot: "bg-info-500",
  },
  success: {
    tone: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
    dot: "bg-success-600",
  },
  muted: {
    tone: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
    dot: "bg-neutral-500",
  },
} as const;

function Chip({ tone, children }: { tone: keyof typeof CHIP; children: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
        CHIP[tone].tone,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", CHIP[tone].dot)} />
      {children}
    </span>
  );
}

function Selfie({ src, name }: { src: string | null; name: string }) {
  if (!src) return <Avatar src={null} name={name} className="size-9" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed URL privat berumur pendek, tidak lewat optimasi gambar
    <img
      src={src}
      alt={`Foto clock in ${name}`}
      className="size-9 shrink-0 rounded-full object-cover ring-1 ring-(--line-strong)"
    />
  );
}

function ReportBlock({
  title,
  icon,
  report,
}: {
  title: string;
  icon: AppIcon;
  report: OverviewEmployee["rencana"];
}) {
  return (
    <DetailSection title={title}>
      {report ? (
        <div className="grid gap-2 rounded-lg border border-(--line-soft) bg-(--band-soft) p-3">
          <p className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            <Icon icon={icon} className="size-4 text-primary" />
            Diisi {formatTimeWIB(report.updatedAt)}
          </p>
          <p className="text-[0.8125rem] whitespace-pre-line">{report.content}</p>
          {report.attachments.length > 0 ? (
            <ul aria-label={`Lampiran ${title.toLowerCase()}`} className="flex flex-wrap gap-2">
              {report.attachments.map((item) =>
                item.url ? (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-3 text-sm font-semibold hover:bg-accent"
                    >
                      <Icon icon={File01Icon} className="size-4" />
                      {item.name}
                    </a>
                  </li>
                ) : null,
              )}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">Belum diisi.</p>
      )}
    </DetailSection>
  );
}

function needsAttention(employee: OverviewEmployee): boolean {
  const day = employee.day;
  if (!day) return employee.scheduled;
  return day.lateMinutes > 0 || day.outside || (day.forgotClockOut && !day.clockOutAt);
}

function MainStatus({ employee }: { employee: OverviewEmployee }) {
  const day = employee.day;
  if (!day && employee.leave?.half === null) return <Chip tone="primary">Cuti</Chip>;
  if (!day) return <Chip tone="muted">Belum absen</Chip>;
  if (day.lateMinutes > 0)
    return <Chip tone="warning">{`Terlambat ${String(day.lateMinutes)} menit`}</Chip>;
  return <Chip tone="success">Tepat waktu</Chip>;
}

function EmployeeCard({ employee }: { employee: OverviewEmployee }) {
  const day = employee.day;
  const flags = day
    ? [
        day.earlyMinutes > 0 ? `Pulang awal ${String(day.earlyMinutes)} menit` : null,
        day.outside ? "Di luar lokasi" : null,
        day.movedLocation ? "Pindah lokasi" : null,
        day.clockInFlexible || day.clockOutFlexible ? "Lokasi fleksibel" : null,
        day.delayed ? "Terkirim tertunda" : null,
        !day.colorChecked ? "Tanpa cek warna" : null,
        day.corrected ? "Jam pulang dikoreksi" : null,
        day.faceScore !== null ? `Wajah cocok ${String(Math.round(day.faceScore * 100))}%` : null,
        day.forgotClockOut && !day.clockOutAt ? "Lupa clock out" : null,
        !employee.scheduled && !employee.leave ? "Masuk di hari libur" : null,
        employee.leave ? `Cuti: ${employee.leave.typeName}` : null,
      ].filter((item): item is string => item !== null)
    : [];
  return (
    <DetailCard
      title={employee.name}
      meta={
        day
          ? `${formatTimeWIB(day.clockInAt)} sampai ${day.clockOutAt ? formatTimeWIB(day.clockOutAt) : "belum pulang"}`
          : employee.leave
            ? employee.leave.typeName
            : "Jadwal masuk hari ini"
      }
      leading={<Selfie src={day?.selfieIn ?? null} name={employee.name} />}
      status={<MainStatus employee={employee} />}
      dialogTitle={employee.name}
      dialogDescription={
        day
          ? "Detail kehadiran hari ini."
          : employee.leave
            ? "Sedang cuti hari ini."
            : "Belum ada absen hari ini."
      }
      dialogIcon={UserCheck01Icon}
    >
      {day ? (
        <>
          <DetailRows
            rows={[
              ["Masuk", formatTimeWIB(day.clockInAt)],
              ["Pulang", day.clockOutAt ? formatTimeWIB(day.clockOutAt) : "Belum clock out"],
              ["Status", <MainStatus key="status" employee={employee} />],
            ]}
          />
          {flags.length > 0 ? (
            <ul aria-label="Catatan kehadiran" className="flex flex-wrap gap-1.5">
              {flags.map((flag) => (
                <li key={flag}>
                  <Chip tone="primary">{flag}</Chip>
                </li>
              ))}
            </ul>
          ) : null}
          <DetailSection title="Lokasi">
            <ClockPlaces day={day} />
          </DetailSection>
          <ReportBlock title="Rencana kegiatan" icon={Task01Icon} report={employee.rencana} />
          <ReportBlock title="Hasil kerja" icon={ClipboardCheckIcon} report={employee.hasil} />
        </>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {employee.leave
            ? `Cuti hari ini: ${employee.leave.typeName}${employee.leave.half ? `, setengah hari ${employee.leave.half}` : ""}.`
            : "Karyawan ini dijadwalkan masuk hari ini tapi belum clock in."}
        </p>
      )}
    </DetailCard>
  );
}
export default async function OwnerAttendancePage({
  searchParams,
}: PageProps<"/portal/owner/absensi">) {
  const user = await requirePortalUser(["owner", "admin"]);
  const today = todayWib();
  const date = pickDate((await searchParams).tanggal, today);
  const [overview, credential, faceStatus] = await Promise.all([
    getAttendanceOverview(date),
    activeCredential(user.id),
    getFaceStatus(),
  ]);
  const { summary } = overview;
  const visible = overview.employees
    .filter((employee) => employee.scheduled || employee.day || employee.leave)
    .sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)));
  const shortDate = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  const arrow =
    "hit-44 flex size-9 items-center justify-center rounded-lg border border-(--line-strong) bg-card text-foreground transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800";

  return (
    <div className="tone-green grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title="Kehadiran"
        description={overview.holiday ? `, ${overview.holiday}` : formatDateWIB(date)}
        actions={
          <nav aria-label="Pilih tanggal" className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Link
                href={`${BASE}?tanggal=${shiftDate(date, -1)}`}
                aria-label="Hari sebelumnya"
                className={arrow}
              >
                <Icon icon={ArrowLeft01Icon} className="arrow-nudge-back size-4" />
              </Link>
              <span className="flex h-9 min-w-[6.5rem] items-center justify-center rounded-lg border border-(--line-strong) bg-card px-3 text-xs font-medium tabular-nums">
                {shortDate}
              </span>
              {date < today ? (
                <Link
                  href={`${BASE}?tanggal=${shiftDate(date, 1)}`}
                  aria-label="Hari berikutnya"
                  className={arrow}
                >
                  <Icon icon={ArrowRight01Icon} className="arrow-nudge size-4" />
                </Link>
              ) : (
                <span aria-hidden="true" className={cn(arrow, "opacity-30 hover:bg-transparent")}>
                  <Icon icon={ArrowRight01Icon} className="arrow-nudge size-4" />
                </span>
              )}
            </div>
            {date !== today ? (
              <Link
                href={BASE}
                className="hit-44 inline-flex h-9 items-center rounded-lg border border-primary-800 bg-primary-700 px-3 text-xs font-medium text-white hover:bg-primary-800"
              >
                Hari ini
              </Link>
            ) : null}
          </nav>
        }
      />
      <StatStrip columns={3} aria-label="Ringkasan kehadiran" role="group">
        <StatCard
          icon={UserGroupIcon}
          tone="blue"
          label="Wajib absen"
          value={String(summary.total)}
        />
        <StatCard
          icon={UserCheck01Icon}
          tone="green"
          label="Hadir"
          value={String(summary.present)}
        />
        <StatCard icon={Alert02Icon} tone="orange" label="Terlambat" value={String(summary.late)} />
        <StatCard
          icon={UserRemove01Icon}
          tone="red"
          label="Belum absen"
          value={String(summary.absent)}
        />
        <StatCard icon={Calendar03Icon} tone="violet" label="Libur" value={String(summary.off)} />
        <StatCard
          icon={CalendarRemove01Icon}
          tone="amber"
          label="Cuti"
          value={String(summary.leave)}
          href="/portal/cuti"
        />
      </StatStrip>
      <section aria-labelledby="menunggu" className="grid gap-3">
        <h2 id="menunggu" className="flex items-center gap-2 text-base font-semibold">
          <Icon icon={Location01Icon} className="size-5" />
          Menunggu persetujuan
          {summary.pending > 0 ? (
            <span className="rounded-full bg-warning-100 px-2.5 py-0.5 text-xs font-semibold text-warning-800 tabular">
              {summary.pending}
            </span>
          ) : null}
        </h2>
        {overview.pending.length === 0 ? (
          <EmptyState
            title="Tidak ada pengajuan yang menunggu"
            description="Pengajuan absen di luar lokasi dari karyawan muncul di sini."
          />
        ) : (
          <ul aria-label="Pengajuan menunggu" className="grid gap-3 lg:grid-cols-2">
            {overview.pending.map((item) => (
              <ExceptionCard
                key={item.id}
                item={item}
                fingerprint={Boolean(credential)}
                face={faceStatus.enrolled}
              />
            ))}
          </ul>
        )}
      </section>
      {overview.decided.length > 0 ? (
        <section aria-labelledby="diputuskan" className="grid gap-3">
          <h2 id="diputuskan" className="flex items-center gap-2 text-base font-semibold">
            <Icon icon={SecurityCheckIcon} className="size-5" />
            Sudah diputuskan
          </h2>
          <ul
            aria-label="Pengajuan diputuskan"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {overview.decided.map((item) => {
              const decision =
                APPROVAL_DECISION_LABEL[item.status === "ditolak" ? "ditolak" : "disetujui"];
              const kind = item.kind === "masuk" ? "Clock in" : "Clock out";
              return (
                <DetailCard
                  key={item.id}
                  title={item.userName}
                  meta={`${kind} ${formatTimeWIB(item.requestedAt)}`}
                  leading={<Avatar src={null} name={item.userName} className="size-9" />}
                  status={
                    <Chip tone={item.status === "ditolak" ? "warning" : "success"}>{decision}</Chip>
                  }
                  dialogTitle={`${kind} ${item.userName}`}
                  dialogDescription={
                    item.cause === "wajah_tidak_cocok" ? "Wajah tidak cocok." : "Di luar lokasi."
                  }
                  dialogIcon={SecurityCheckIcon}
                  actions={
                    item.verifyCode ? (
                      <a
                        href={new URL(
                          verificationPath(item.verifyCode),
                          env.NEXT_PUBLIC_SITE_URL,
                        ).toString()}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-(--line-strong) px-4 text-sm font-semibold text-primary hover:bg-primary-50 sm:flex-none"
                      >
                        <Icon icon={SecurityCheckIcon} className="size-4" />
                        Verifikasi
                      </a>
                    ) : null
                  }
                >
                  <DetailRows
                    rows={[
                      ["Diajukan", formatTimeWIB(item.requestedAt)],
                      ["Lokasi terdekat", item.nearestName ?? "Tidak diketahui"],
                      ["Alasan", item.reason],
                      ["Keputusan", decision],
                      ["Oleh", item.signerName ?? "Penyetuju"],
                      ["Diputuskan", item.decidedAt ? formatTimeWIB(item.decidedAt) : "-"],
                      ["Catatan", item.decisionNote ?? "-"],
                    ]}
                  />
                </DetailCard>
              );
            })}
          </ul>{" "}
        </section>
      ) : null}
      <section aria-labelledby="karyawan" className="grid gap-3">
        <h2 id="karyawan" className="text-sm font-semibold">
          Karyawan hari ini
        </h2>
        {overview.employees.length === 0 ? (
          <EmptyState
            title="Belum ada karyawan yang wajib absensi"
            description="Undang karyawan dari menu Karyawan. Kehadirannya tampil di sini."
            action={
              <Link
                href="/portal/owner/karyawan"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                Undang karyawan
              </Link>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="Semua karyawan libur"
            description="Tidak ada jadwal masuk di tanggal ini."
          />
        ) : (
          <ul
            aria-label="Kehadiran karyawan"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {visible.map((employee) => (
              <EmployeeCard key={employee.id} employee={employee} />
            ))}
          </ul>
        )}
      </section>{" "}
    </div>
  );
}
