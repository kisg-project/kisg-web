import Link from "next/link";
import { ArrowRight01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { MarkReadButton } from "./announcement-dialogs";

export function MandatoryAnnouncements({
  items,
}: {
  items: readonly { id: string; title: string; body: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Pengumuman wajib dibaca" className="grid gap-2">
      {items.map((item) => (
        <article
          key={item.id}
          aria-label={`Wajib dibaca: ${item.title}`}
          className="grid gap-2 rounded-xl border border-info-200 bg-info-50 px-3.5 py-3 text-info-900 dark:border-info-900 dark:bg-info-950 dark:text-info-100"
        >
          <div className="flex min-w-0 items-start gap-3">
            <Icon icon={Megaphone01Icon} className="mt-0.5 size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[0.8125rem] font-semibold">{item.title}</h2>
              <p className="line-clamp-2 text-xs [overflow-wrap:anywhere]">{item.body}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Link
              href={`/portal/pengumuman?pengumuman=${item.id}`}
              className="group inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold hover:bg-info-100 dark:hover:bg-info-900"
            >
              Baca selengkapnya
              <Icon icon={ArrowRight01Icon} className="arrow-nudge size-4" />
            </Link>
            <MarkReadButton id={item.id} title={item.title} />
          </div>
        </article>
      ))}
    </section>
  );
}
