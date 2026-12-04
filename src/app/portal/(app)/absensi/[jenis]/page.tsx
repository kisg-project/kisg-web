import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { ATTENDANCE_KIND_LABEL } from "@/config/attendance";
import { PORTAL_AREAS } from "@/config/portal";
import { ClockFlow, getFaceStatus, getMyAttendance, serverTimeMs } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";

export const metadata: Metadata = { title: "Clock in atau clock out" };

const ROLES = PORTAL_AREAS.find((area) => area.prefix === "/portal/absensi")?.roles ?? [];

export default async function ClockPage({ params }: PageProps<"/portal/absensi/[jenis]">) {
  const { jenis } = await params;
  if (jenis !== "masuk" && jenis !== "pulang") notFound();
  const user = await requirePortalUser(ROLES, { skipWorkReport: true });
  const [{ today }, face] = await Promise.all([getMyAttendance(user.id), getFaceStatus()]);
  const enrollHref = `/portal/absensi/wajah?next=${encodeURIComponent(`/portal/absensi/${jenis}`)}`;
  if (face.required && !face.enrolled) redirect(enrollHref);
  if (jenis === "masuk" && today) redirect("/portal/absensi");
  if (jenis === "pulang" && (!today || today.clockOutAt)) redirect("/portal/absensi");
  const label = ATTENDANCE_KIND_LABEL[jenis];
  return (
    <div className="tone-green grid gap-4">
      <PageHeader
        backHref="/portal/absensi"
        backLabel="Kembali ke absensi"
        title={label}
        description="Pastikan GPS aktif dan wajah terlihat jelas."
      />
      <div className="mx-auto grid w-full max-w-lg">
        <ClockFlow
          kind={jenis}
          homeHref="/portal/absensi"
          nextHref={jenis === "masuk" ? "/portal/absensi/rencana" : "/portal/absensi/hasil"}
          enrollHref={enrollHref}
          serverNow={serverTimeMs()}
        />
      </div>
    </div>
  );
}
