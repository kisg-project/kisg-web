import Link from "next/link";
import { Calendar03Icon, Task01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { formatDateTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AgendaItem } from "../types";

export function AgendaList({ items }: { items: readonly AgendaItem[] }) {
  return (
    <section aria-labelledby="agenda-saya" className="grid gap-2">
      <h2 id="agenda-saya" className="px-1 text-sm font-semibold">
        Agenda 7 hari
      </h2>
      {items.length === 0 ? (
        <EmptyState
          title="Belum ada agenda"
          description="Jadwal survei dan tugas follow-up muncul di sini."
        />
      ) : (
        <ul aria-label="Agenda saya" className="divide-y divide-(--line-soft) app-card">
          {items.map((item) => {
            const late = item.overdue;
            return (
              <li key={`${item.kind}-${item.id}`}>
                <Link
                  href={`/portal/crm/${item.leadId}`}
                  className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-(--band-soft)"
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full",
                      item.kind === "jadwal"
                        ? "bg-violet-100 text-violet-700"
                        : "bg-warning-100 text-warning-800",
                    )}
                  >
                    <Icon
                      icon={item.kind === "jadwal" ? Calendar03Icon : Task01Icon}
                      className="size-4"
                    />
                  </span>
                  <span className="min-w-0 flex-1 text-[0.8125rem]">
                    <span className="block font-semibold">
                      {item.title}, {item.leadName}
                    </span>
                    <span
                      className={cn(
                        "block text-xs",
                        late ? "text-danger-700" : "text-muted-foreground",
                      )}
                    >
                      {late ? "Lewat tenggat " : ""}
                      {formatDateTimeWIB(item.at)}
                      {item.location ? `, ${item.location}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
