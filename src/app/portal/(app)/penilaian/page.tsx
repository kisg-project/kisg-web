import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import {
  COMPETENCY_TEMPLATE_ROLES,
  PERFORMANCE_HR_ROLES,
  PERFORMANCE_ROLES,
  PERFORMANCE_WEIGHT_ROLES,
} from "@/config/performance";
import { requirePortalUser } from "@/features/auth";
import { PerformanceBoardView } from "@/features/performance";
import { getPerformanceBoard } from "@/features/performance/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Penilaian kinerja" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ penilaian?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, PERFORMANCE_ROLES)) notFound();
  const board = await getPerformanceBoard({
    isHr: hasAny(user.roles, PERFORMANCE_HR_ROLES),
    assessed: !user.roles.includes("owner"),
    canTemplate: hasAny(user.roles, COMPETENCY_TEMPLATE_ROLES),
    canWeight: hasAny(user.roles, PERFORMANCE_WEIGHT_ROLES),
  });
  const { penilaian } = await searchParams;
  const focusId = typeof penilaian === "string" && UUID.test(penilaian) ? penilaian : null;
  const description = board.openCycle
    ? `${board.openCycle.name} berjalan`
    : "Belum ada periode berjalan";
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Penilaian kinerja" description={description} />
      <PerformanceBoardView
        board={board}
        today={toJakartaDateString(new Date())}
        focusId={focusId}
      />
    </div>
  );
}
