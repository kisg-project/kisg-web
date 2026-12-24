import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { Badge } from "@/components/ui/badge";
import { requireCmsUser } from "@/features/cms-panel";
import {
  CreateLandingDialog,
  listCmsLandingPages,
  listCmsProjects,
  LP_STATUS_LABEL,
} from "@/features/landing-builder";
import { formatDateTimeWIB } from "@/lib/format";

export const metadata: Metadata = { title: "Landing page" };

export default async function CmsLandingPagesPage() {
  await requireCmsUser();
  const [pages, projects] = await Promise.all([listCmsLandingPages(), listCmsProjects()]);
  const available = projects.filter((project) => !project.soldOut);
  return (
    <div className="tone-blue grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Landing page" description="Halaman iklan di alamat /lp." />
        <CreateLandingDialog projects={available} />
      </div>
      {pages.length === 0 ? (
        <EmptyState
          title="Belum ada landing page."
          description="Buat landing page pertama lewat tombol di atas."
        />
      ) : (
        <ul aria-label="Daftar landing page" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {pages.map((page) => (
            <li key={page.id}>
              <Link
                href={`/cms/landing-page/${page.id}`}
                className="group flex lift flex-col gap-2 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0">
                  <span className="block font-semibold group-hover:text-primary">{page.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    /lp/{page.slug}, {page.projectName}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                  {page.variants > 0 ? (
                    <span>{`${String(page.variants + 1)} versi diuji`}</span>
                  ) : null}
                  {page.status === "terjadwal" && page.publishAt ? (
                    <span>Terbit {formatDateTimeWIB(page.publishAt)}</span>
                  ) : null}
                  <Badge variant={page.status === "terbit" ? "default" : "secondary"}>
                    {LP_STATUS_LABEL[page.status]}
                  </Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
