import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { WARNING_MANAGE_ROLES, WARNING_ROLES } from "@/config/warnings";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { WarningBoardView, isActiveWarning } from "@/features/warnings";
import { getWarningBoard } from "@/features/warnings/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Surat peringatan" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function WarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ sp?: string | string[]; karyawan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, WARNING_ROLES)) notFound();
  const board = await getWarningBoard({
    id: user.id,
    isHr: hasAny(user.roles, WARNING_MANAGE_ROLES),
  });
  const { sp, karyawan } = await searchParams;
  const focusId = typeof sp === "string" && UUID.test(sp) ? sp : null;
  const focusUserId = typeof karyawan === "string" && UUID.test(karyawan) ? karyawan : null;
  const today = toJakartaDateString(new Date());
  const waiting = board.letters.filter((item) => item.status === "menunggu").length;
  const active = board.letters.filter((item) => isActiveWarning(item, today)).length;
  return (
    <div className="tone-red grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Surat peringatan"
        description={`${String(waiting)} menunggu persetujuan, ${String(active)} aktif`}
      />
      <WarningBoardView
        board={board}
        today={today}
        focusId={focusId}
        focusUserId={focusUserId}
        verifyBase={env.NEXT_PUBLIC_SITE_URL}
      />
    </div>
  );
}
