import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { CHAT_INBOX_ROLES, CHAT_LIMITS, CHAT_MANAGER_ROLES } from "@/config/chat";
import { requirePortalUser } from "@/features/auth";
import { ChatInboxCard } from "@/features/chat/inbox";
import { canTakeChat, listChatInbox, type ChatInboxFilter } from "@/features/chat/server";
import { listAssignableMarketing } from "@/features/crm/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbox chat" };

const FILTERS: readonly { value: ChatInboxFilter; label: string }[] = [
  { value: "perlu", label: "Perlu ditangani" },
  { value: "semua", label: `Semua ${String(CHAT_LIMITS.inboxDays)} hari` },
];

export default async function ChatInboxPage({ searchParams }: PageProps<"/portal/crm/inbox">) {
  const user = await requirePortalUser(CHAT_INBOX_ROLES);
  const params = await searchParams;
  const filter: ChatInboxFilter = params.tampil === "semua" ? "semua" : "perlu";
  const focus = typeof params.chat === "string" ? params.chat : undefined;
  const manager = user.roles.some((role) =>
    (CHAT_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const [sessions, canTake, marketers] = await Promise.all([
    listChatInbox(focus ? "semua" : filter, user.id, manager),
    canTakeChat(),
    manager ? listAssignableMarketing() : Promise.resolve([]),
  ]);
  const chip =
    "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold";
  const active = focus ? "semua" : filter;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Inbox chat"
        description="Percakapan pengunjung website dengan Jaka. Ambil alih untuk membalas langsung."
      />
      <nav aria-label="Saring percakapan" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Link
            key={item.value}
            href={item.value === "perlu" ? "/portal/crm/inbox" : "/portal/crm/inbox?tampil=semua"}
            aria-current={active === item.value ? "page" : undefined}
            className={cn(chip, active === item.value && "bg-primary-700 text-white")}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {!canTake ? (
        <p className="text-sm text-muted-foreground">Clock in dulu untuk mengambil alih chat.</p>
      ) : null}
      {sessions.length === 0 ? (
        <EmptyState
          title={active === "perlu" ? "Tidak ada pengunjung yang menunggu" : "Belum ada percakapan"}
          description="Pengunjung yang minta dihubungkan ke marketing muncul di sini."
        />
      ) : (
        <ul
          aria-label="Daftar percakapan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {sessions.map((session) => (
            <ChatInboxCard
              key={session.id}
              session={session}
              userId={user.id}
              canTake={canTake}
              manager={manager}
              marketers={marketers}
              defaultOpen={session.id === focus}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
