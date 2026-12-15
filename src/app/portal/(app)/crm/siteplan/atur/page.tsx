import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { UNIT_MANAGER_ROLES } from "@/config/units";
import { requirePortalUser } from "@/features/auth";
import { SiteplanEditor } from "@/features/units";
import { getUnitStock } from "@/features/units/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Atur siteplan" };

export default async function SiteplanSetupPage({
  searchParams,
}: PageProps<"/portal/crm/siteplan/atur">) {
  await requirePortalUser(UNIT_MANAGER_ROLES);
  const params = await searchParams;
  const requested = typeof params.proyek === "string" ? params.proyek : undefined;
  const stock = await getUnitStock({});
  const project = stock.projects.find((entry) => entry.id === requested) ?? stock.projects[0];

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Atur siteplan"
        description="Unggah gambar dan tandai posisi setiap unit."
        actions={
          <Link
            href={project ? `/portal/crm/siteplan?proyek=${project.id}` : "/portal/crm/siteplan"}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            <Icon icon={ArrowLeft01Icon} size={16} className="arrow-nudge-back" />
            Lihat siteplan
          </Link>
        }
      />
      {stock.projects.length > 1 ? (
        <nav aria-label="Pilih proyek" className="flex flex-wrap gap-2">
          {stock.projects.map((entry) => (
            <Link
              key={entry.id}
              href={`/portal/crm/siteplan/atur?proyek=${entry.id}`}
              aria-current={entry.id === project?.id ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold",
                entry.id === project?.id && "bg-primary-700 text-white",
              )}
            >
              {entry.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {project ? (
        <SiteplanEditor
          key={project.id}
          projectId={project.id}
          projectName={project.name}
          image={project.siteplan}
          units={stock.units
            .filter((unit) => unit.projectId === project.id)
            .map((unit) => ({
              id: unit.id,
              code: unit.code,
              status: unit.status,
              points: unit.siteplanPoints,
            }))}
        />
      ) : (
        <EmptyState
          title="Belum ada proyek"
          description="Proyek muncul setelah ditambahkan di CMS."
        />
      )}
    </div>
  );
}
