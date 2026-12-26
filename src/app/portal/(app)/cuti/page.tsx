import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Analytics01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { LEAVE_ROLES } from "@/config/leave";
import { requirePortalUser } from "@/features/auth";
import { LeaveBoardView } from "@/features/leave";
import { getLeaveBoard } from "@/features/leave/server";

export const metadata: Metadata = { title: "Cuti dan izin" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function LeavePage({
  searchParams,
}: {
  searchParams: Promise<{ cuti?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => LEAVE_ROLES.includes(role))) notFound();
  const board = await getLeaveBoard({ id: user.id, roles: user.roles });
  const { cuti } = await searchParams;
  const focusId = typeof cuti === "string" && UUID.test(cuti) ? cuti : null;
  const waiting = board.requests.filter((item) => item.status === "menunggu").length;
  const onLeave = board.requests.filter(
    (item) =>
      item.status === "disetujui" && item.startsOn <= board.today && item.endsOn >= board.today,
  ).length;
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Cuti dan izin"
        description={`${String(waiting)} menunggu persetujuan, ${String(onLeave)} cuti hari ini`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/portal/cuti/laporan">
              <Icon icon={Analytics01Icon} size={16} />
              Laporan
            </Link>
          </Button>
        }
      />
      <LeaveBoardView board={board} focusId={focusId} />
    </div>
  );
}
