import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { CONTRACT_MANAGE_ROLES, CONTRACT_READ_ROLES } from "@/config/contracts";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { ChangeBoardView } from "@/features/employment-changes";
import { getChangeBoard } from "@/features/employment-changes/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Mutasi dan promosi" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function ChangesPage({
  searchParams,
}: {
  searchParams: Promise<{ mutasi?: string | string[]; karyawan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, CONTRACT_READ_ROLES)) notFound();
  const board = await getChangeBoard({
    id: user.id,
    canManage: hasAny(user.roles, CONTRACT_MANAGE_ROLES),
  });
  const { mutasi, karyawan } = await searchParams;
  const focusId = typeof mutasi === "string" && UUID.test(mutasi) ? mutasi : null;
  const focusUserId = typeof karyawan === "string" && UUID.test(karyawan) ? karyawan : null;
  const scheduled = board.changes.filter((item) => item.status === "terjadwal").length;
  const waiting = board.changes.filter((item) => item.status === "menunggu").length;
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Mutasi dan promosi"
        description={`${String(waiting)} menunggu persetujuan, ${String(scheduled)} terjadwal`}
      />
      <ChangeBoardView
        board={board}
        today={toJakartaDateString(new Date())}
        focusId={focusId}
        focusUserId={focusUserId}
        verifyBase={env.NEXT_PUBLIC_SITE_URL}
      />
    </div>
  );
}
