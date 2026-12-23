import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { ANNOUNCEMENT_ROLES, ANNOUNCER_ROLES } from "@/config/announcements";
import { AnnouncementBoardView } from "@/features/announcements";
import { getAnnouncementBoard } from "@/features/announcements/server";
import { requirePortalUser } from "@/features/auth";

export const metadata: Metadata = { title: "Pengumuman" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ pengumuman?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => ANNOUNCEMENT_ROLES.includes(role))) notFound();
  const board = await getAnnouncementBoard({
    id: user.id,
    canManage: user.roles.some((role) => ANNOUNCER_ROLES.includes(role)),
  });
  const { pengumuman } = await searchParams;
  const focusId = typeof pengumuman === "string" && UUID.test(pengumuman) ? pengumuman : null;
  const unread = board.feed.filter((item) => !item.readAt).length;
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Pengumuman"
        description={unread > 0 ? `${String(unread)} belum dibaca` : "Semua sudah dibaca"}
      />
      <AnnouncementBoardView board={board} focusId={focusId} />
    </div>
  );
}
