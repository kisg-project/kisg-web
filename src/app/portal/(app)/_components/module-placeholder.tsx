import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight01Icon,
  CalendarCheckIn01Icon,
  Certificate01Icon,
  Login03Icon,
  Logout03Icon,
  TaskDaily01Icon,
  TimeQuarterPassIcon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { mustAttend } from "@/config/attendance";
import { CERTIFICATE_ROLES } from "@/config/certificates";
import type { AppRole } from "@/config/roles";
import type { InheritedDuty } from "@/lib/auth/account-roles";
import { PORTAL_AREAS, ROLE_HOME } from "@/config/portal";
import { getMyAttendance, getMyDayOff, getMyWorkReports } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";
import { MandatoryAnnouncements } from "@/features/announcements";
import { getUnreadMandatory } from "@/features/announcements/server";
import { getCertificateAttention } from "@/features/certificates/server";
import { formatTimeWIB } from "@/lib/format";
import { HomeHeader } from "./home-header";
import { NextStepCard, type NextStep } from "./next-step-card";
import { ShortcutSection } from "./shortcut-section";

const clock = (value: string) => formatTimeWIB(value).replace(" WIB", "");

async function CertificateAlert({ roles, userId }: { roles: readonly AppRole[]; userId: string }) {
  const attention = await getCertificateAttention();
  const team = roles.some((role) => CERTIFICATE_ROLES.includes(role));
  const others = [...attention.keys()].filter((id) => id !== userId).length;
  const own = attention.get(userId) ?? 0;
  const alert =
    team && others > 0
      ? {
          href: "/portal/sertifikat",
          title: `${String(others)} karyawan perlu memperbarui sertifikat`,
          text: "Sertifikat wajib belum ada, habis, atau segera habis",
        }
      : own > 0
        ? {
            href: "/portal/akun/data-karyawan",
            title: `${String(own)} sertifikat wajib Anda perlu diperbarui`,
            text: "Unggah sertifikat terbaru di data karyawan",
          }
        : null;
  if (!alert) return null;
  return (
    <Link
      href={alert.href}
      className="group flex min-h-14 items-center gap-3 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-3 text-warning-800 transition-colors hover:bg-warning-100 dark:border-warning-900 dark:bg-warning-950 dark:text-warning-200"
    >
      <Icon icon={Certificate01Icon} className="size-5 shrink-0" />
      <span className="min-w-0 flex-1 text-[0.8125rem] font-semibold">
        {alert.title}
        <span className="block text-xs font-normal">{alert.text}</span>
      </span>
      <Icon icon={ArrowRight01Icon} className="arrow-nudge size-4 shrink-0" />
    </Link>
  );
}

async function MandatoryReading() {
  return <MandatoryAnnouncements items={await getUnreadMandatory()} />;
}

async function AttendanceStats({ userId }: { userId: string }) {
  const [{ today, history, needsCorrection }, reports, dayOff] = await Promise.all([
    getMyAttendance(userId),
    getMyWorkReports(userId),
    getMyDayOff(userId),
  ]);
  const step: NextStep =
    !today && dayOff.leave?.half === null
      ? {
          pose: "jempol",
          title: "Anda cuti hari ini",
          text: `. Tidak perlu absen.`,
          href: `/portal/cuti?cuti=${dayOff.leave.id}`,
          action: "Lihat cuti",
        }
      : !today && dayOff.holiday
        ? {
            pose: "jempol",
            title: `Hari ini libur: ${dayOff.holiday}`,
            text: "Tidak perlu absen.",
            href: "/portal/absensi",
            action: "Lihat absensi",
          }
        : !today
          ? {
              pose: "melambai",
              title: "Belum clock in hari ini",
              text: "Foto wajah dan lokasi di titik absensi.",
              href: "/portal/absensi/masuk",
              action: "Clock in sekarang",
            }
          : !reports.rencana
            ? {
                pose: "clipboard",
                title: "Isi rencana kerja hari ini",
                text: "Wajib sebelum membuka modul lain.",
                href: "/portal/absensi/rencana",
                action: "Isi rencana",
              }
            : !today.clockOutAt
              ? {
                  pose: "tablet",
                  title: "Clock out saat pekerjaan selesai",
                  text: "Setelah itu isi hasil kerja hari ini.",
                  href: "/portal/absensi/pulang",
                  action: "Clock out",
                }
              : !reports.hasil
                ? {
                    pose: "clipboard",
                    title: "Kirim hasil kerja hari ini",
                    text: "Lampirkan foto kalau ada.",
                    href: "/portal/absensi/hasil",
                    action: "Isi hasil kerja",
                  }
                : {
                    pose: "jempol",
                    title: "Absensi hari ini lengkap",
                    text: "Terima kasih, sampai besok.",
                    href: "/portal/absensi",
                    action: "Lihat riwayat",
                  };
  return (
    <>
      <NextStepCard step={step} />
      {needsCorrection.length > 0 ? (
        <Link
          href="/portal/absensi#koreksi-pulang"
          className="group flex min-h-14 items-center gap-3 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-danger-800 transition-colors hover:bg-danger-100 dark:border-danger-900 dark:bg-danger-950 dark:text-danger-200"
        >
          <Icon icon={TimeQuarterPassIcon} className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 text-[0.8125rem] font-semibold">
            Lupa clock out {needsCorrection.length} hari
            <span className="block text-xs font-normal">Ajukan koreksi jam pulang</span>
          </span>
          <Icon icon={ArrowRight01Icon} className="arrow-nudge size-4 shrink-0" />
        </Link>
      ) : null}
      <section aria-labelledby="status-hari-ini" className="grid gap-3">
        <h2 id="status-hari-ini" className="text-sm font-semibold">
          Status hari ini
        </h2>
        <StatStrip>
          <StatCard
            icon={Login03Icon}
            tone="green"
            label={
              today && today.lateMinutes > 0
                ? `Terlambat ${String(today.lateMinutes)} menit`
                : "Clock in"
            }
            value={today ? clock(today.clockInAt) : "Belum"}
            href="/portal/absensi"
          />
          <StatCard
            icon={TaskDaily01Icon}
            tone="violet"
            label="Rencana kerja"
            value={reports.rencana ? "Terisi" : "Belum"}
            href="/portal/absensi"
          />
          <StatCard
            icon={Logout03Icon}
            tone="orange"
            label="Clock out"
            value={today?.clockOutAt ? clock(today.clockOutAt) : "Belum"}
            href="/portal/absensi"
          />
          <StatCard
            icon={CalendarCheckIn01Icon}
            tone="blue"
            label="Hadir 7 hari terakhir"
            value={`${String(history.length)} hari`}
            href="/portal/absensi"
          />
        </StatStrip>
      </section>
    </>
  );
}

export async function ModulePlaceholder({ prefix }: { prefix: string }) {
  const area = PORTAL_AREAS.find((item) => item.prefix === prefix);
  if (!area) throw new Error(`Area portal tidak dikenal: ${prefix}`);
  const user = await requirePortalUser(area.roles);
  if (ROLE_HOME[user.role] !== prefix) notFound();
  return (
    <div className="grid gap-5">
      <HomeIntro roles={user.ownRoles} duties={user.duties} userId={user.id} label={area.label} />
      <ShortcutSection roles={user.roles} primary={user.role} label={`Modul ${area.label}`} />
    </div>
  );
}

export function HomeIntro({
  roles,
  duties,
  userId,
  label,
}: {
  roles: AppRole[];
  duties: readonly InheritedDuty[];
  userId: string;
  label: string;
}) {
  return (
    <>
      <HomeHeader roles={roles} duties={duties} description={label} />
      <MandatoryReading />
      {mustAttend(roles) ? <AttendanceStats userId={userId} /> : null}
      <CertificateAlert roles={roles} userId={userId} />
    </>
  );
}
