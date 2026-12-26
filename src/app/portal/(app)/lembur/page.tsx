import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { OVERTIME_ROLES } from "@/config/overtime";
import { requirePortalUser } from "@/features/auth";
import { OvertimeBoardView } from "@/features/overtime";
import { getOvertimeBoard } from "@/features/overtime/server";

export const metadata: Metadata = { title: "Lembur" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function OvertimePage({
  searchParams,
}: {
  searchParams: Promise<{ lembur?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => OVERTIME_ROLES.includes(role))) notFound();
  const board = await getOvertimeBoard({ id: user.id, roles: user.roles });
  const { lembur } = await searchParams;
  const focusId = typeof lembur === "string" && UUID.test(lembur) ? lembur : null;
  const waiting = board.requests.filter((item) => item.status === "menunggu").length;
  const today = board.requests.filter(
    (item) => item.status === "disetujui" && item.workDate === board.today,
  ).length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Lembur"
        description={`${String(waiting)} menunggu persetujuan, ${String(today)} lembur hari ini`}
      />
      <OvertimeBoardView board={board} focusId={focusId} />
    </div>
  );
}
