import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { LETTER_MANAGE_ROLES, LETTER_ROLES, LETTER_TEMPLATE_ROLES } from "@/config/letters";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { LetterBoardView } from "@/features/letters";
import { getLetterBoard } from "@/features/letters/server";

export const metadata: Metadata = { title: "Surat" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function LettersPage({
  searchParams,
}: {
  searchParams: Promise<{ surat?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, LETTER_ROLES)) notFound();
  const board = await getLetterBoard({
    id: user.id,
    canManage: hasAny(user.roles, LETTER_MANAGE_ROLES),
    canEditTemplates: hasAny(user.roles, LETTER_TEMPLATE_ROLES),
  });
  const { surat } = await searchParams;
  const focusId = typeof surat === "string" && UUID.test(surat) ? surat : null;
  const review = board.letters.filter(
    (item) => item.status === "diajukan" || item.status === "dikembalikan",
  ).length;
  const issued = board.letters.filter((item) => item.status === "terbit").length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Surat"
        description={
          board.canManage
            ? `${String(review)} perlu diperiksa, ${String(issued)} terbit`
            : `${String(issued)} surat terbit`
        }
      />
      <LetterBoardView board={board} focusId={focusId} verifyBase={env.NEXT_PUBLIC_SITE_URL} />
    </div>
  );
}
