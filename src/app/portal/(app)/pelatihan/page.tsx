import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { TRAINING_MANAGE_ROLES, TRAINING_ROLES } from "@/config/trainings";
import { requirePortalUser } from "@/features/auth";
import { TrainingBoardView } from "@/features/trainings";
import { getTrainingBoard } from "@/features/trainings/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Pelatihan" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function TrainingsPage({
  searchParams,
}: {
  searchParams: Promise<{ pelatihan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, TRAINING_ROLES)) notFound();
  const board = await getTrainingBoard({
    userId: user.id,
    canManage: hasAny(user.roles, TRAINING_MANAGE_ROLES),
  });
  const { pelatihan } = await searchParams;
  const focusId = typeof pelatihan === "string" && UUID.test(pelatihan) ? pelatihan : null;
  const upcoming = board.programs.filter((item) => item.status === "terjadwal").length;
  const waiting = board.requests.filter((item) => item.status === "menunggu").length;
  return (
    <div className="tone-blue grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Pelatihan"
        description={`${String(upcoming)} terjadwal, ${String(waiting)} pengajuan menunggu`}
      />
      <TrainingBoardView board={board} today={toJakartaDateString(new Date())} focusId={focusId} />
    </div>
  );
}
