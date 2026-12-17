import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { HIRE_ROLES, RECRUITMENT_ROLES } from "@/config/recruitment";
import { requirePortalUser } from "@/features/auth";
import { RecruitmentBoardView } from "@/features/recruitment";
import { getRecruitmentBoard } from "@/features/recruitment/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Rekrutmen" };

export default async function RecruitmentPage() {
  const user = await requirePortalUser(RECRUITMENT_ROLES);
  const board = await getRecruitmentBoard();
  const open = board.applications.filter(
    (item) => item.status !== "diterima" && item.status !== "ditolak",
  ).length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Rekrutmen"
        description={`${String(open)} lamaran diproses dari ${String(board.applications.length)} lamaran`}
      />
      <RecruitmentBoardView
        board={board}
        canHire={user.roles.some((role) => (HIRE_ROLES as readonly string[]).includes(role))}
        today={toJakartaDateString(new Date())}
      />
    </div>
  );
}
