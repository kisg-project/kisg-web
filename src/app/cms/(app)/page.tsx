import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { getCmsSummary, requireCmsUser } from "@/features/cms-panel";
import { listCmsLandingPages } from "@/features/landing-builder";
import {
  ArrowRight02Icon,
  Briefcase01Icon,
  News01Icon,
  WebDesign01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export const metadata: Metadata = { title: "Ringkasan" };

export default async function CmsHomePage() {
  const user = await requireCmsUser();
  const [summary, landingPages] = await Promise.all([getCmsSummary(), listCmsLandingPages()]);
  const cards = [
    {
      href: "/cms/berita",
      title: "Berita",
      icon: News01Icon,
      published: summary.posts.published,
      drafts: summary.posts.drafts,
    },
    {
      href: "/cms/lowongan",
      title: "Lowongan",
      icon: Briefcase01Icon,
      published: summary.careers.published,
      drafts: summary.careers.drafts,
    },
    {
      href: "/cms/landing-page",
      title: "Landing page",
      icon: WebDesign01Icon,
      published: landingPages.filter((page) => page.status === "terbit").length,
      drafts: landingPages.filter((page) => page.status === "draft").length,
    },
  ] as const;
  return (
    <div className="tone-mint grid gap-4">
      <PageHeader
        title="Panel CMS"
        description={`Masuk sebagai ${user.fullName || user.email}. Perubahan yang diterbitkan langsung tampil di website.`}
      />
      <ul aria-label="Ringkasan konten" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <li key={card.href}>
            <Link
              href={card.href}
              className="group flex h-full lift items-start gap-4 rounded-lg border bg-card p-5"
            >
              <span className="icon-chip flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-50 text-primary-700">
                <Icon icon={card.icon} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold group-hover:text-primary">{card.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground tabular">
                  {card.published} terbit, {card.drafts} draf
                </span>
              </span>
              <Icon icon={ArrowRight02Icon} aria-hidden="true" className="size-5 text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
