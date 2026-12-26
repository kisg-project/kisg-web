import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { LEAVE_ROLES } from "@/config/leave";
import { requirePortalUser } from "@/features/auth";
import { LeaveReportView, MONTH } from "@/features/leave-report";
import { getLeaveReport } from "@/features/leave-report/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Laporan cuti dan lembur" };

function monthOptions(current: string, selected: string) {
  const [year = 2000, month = 1] = current.split("-").map(Number);
  const values = Array.from({ length: 24 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return date.toISOString().slice(0, 7);
  });
  if (!values.includes(selected)) values.unshift(selected);
  const format = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return values.map((value) => ({
    value,
    label: format.format(new Date(`${value}-01T00:00:00Z`)),
  }));
}

export default async function LeaveReportPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => LEAVE_ROLES.includes(role))) notFound();
  const current = toJakartaDateString(new Date()).slice(0, 7);
  const { bulan } = await searchParams;
  const month =
    typeof bulan === "string" && MONTH.test(bulan) && bulan <= current ? bulan : current;
  const report = await getLeaveReport({ id: user.id, roles: user.roles }, month);
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Laporan cuti dan lembur"
        description={`${report.label}, cuti, izin, dan lembur yang disetujui`}
      />
      <LeaveReportView report={report} months={monthOptions(current, month)} />
    </div>
  );
}
