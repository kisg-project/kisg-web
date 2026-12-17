import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { requirePortalUser } from "@/features/auth";
import { TeamBoardView } from "@/features/teams";
import { getTeamBoard } from "@/features/teams/server";

export const metadata: Metadata = { title: "Tim dan proyek" };

export default async function TeamsPage() {
  await requirePortalUser(["owner", "admin"]);
  const board = await getTeamBoard();
  const assigned = board.projects.reduce((sum, project) => sum + project.assignments.length, 0);
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Tim dan proyek"
        description={`${String(board.teams.length)} tim, ${String(assigned)} penugasan proyek`}
      />
      <TeamBoardView board={board} />
    </div>
  );
}
