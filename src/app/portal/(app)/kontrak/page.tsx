import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { CONTRACT_READ_ROLES } from "@/config/contracts";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { ContractBoardView } from "@/features/contracts";
import { getContractBoard } from "@/features/contracts/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Kontrak kerja" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ContractsPage({
  searchParams,
}: {
  searchParams: Promise<{ kontrak?: string | string[]; karyawan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => (CONTRACT_READ_ROLES as readonly string[]).includes(role))) {
    notFound();
  }
  const board = await getContractBoard({ id: user.id, roles: user.roles });
  const { kontrak, karyawan } = await searchParams;
  const focusId = typeof kontrak === "string" && UUID.test(kontrak) ? kontrak : null;
  const focusUserId = typeof karyawan === "string" && UUID.test(karyawan) ? karyawan : null;
  const running = board.contracts.filter((item) => item.status === "berlaku").length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Kontrak kerja" description={`${String(running)} kontrak berlaku`} />
      <ContractBoardView
        board={board}
        today={toJakartaDateString(new Date())}
        focusId={focusId}
        focusUserId={focusUserId}
        verifyBase={env.NEXT_PUBLIC_SITE_URL}
      />
    </div>
  );
}
