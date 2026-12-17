import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { CHECKLIST_ROLES } from "@/config/onboarding";
import { requirePortalUser } from "@/features/auth";
import { ChecklistBoardView } from "@/features/onboarding";
import { getChecklistBoard } from "@/features/onboarding/server";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Onboarding" };

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ checklist?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  const board = await getChecklistBoard({ id: user.id, roles: user.roles });
  const listed = user.roles.some((role) => (CHECKLIST_ROLES as readonly string[]).includes(role));
  if (!listed && board.checklists.length === 0) notFound();
  const { checklist } = await searchParams;
  const focus =
    typeof checklist === "string" && /^[0-9a-f-]{36}$/i.test(checklist) ? checklist : null;
  const running = board.checklists.filter((item) => item.status === "berjalan").length;
  return (
    <div className="tone-green grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Onboarding"
        description={`${String(running)} checklist onboarding dan offboarding berjalan`}
      />
      <ChecklistBoardView board={board} today={toJakartaDateString(new Date())} focusId={focus} />
    </div>
  );
}
