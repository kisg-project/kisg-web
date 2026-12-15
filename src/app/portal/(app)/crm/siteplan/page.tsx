import type { Metadata } from "next";
import Link from "next/link";
import { MapsLocation01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { SiteplanLegend } from "@/components/shared/siteplan-canvas";
import { EmptyState } from "@/components/shared/state-message";
import { UNIT_MANAGER_ROLES, UNIT_STATUSES, type UnitStatus } from "@/config/units";
import { requirePortalUser } from "@/features/auth";
import { listLeads } from "@/features/crm/server";
import { getOfferRules, listActivePromos } from "@/features/sales/server";
import { SiteplanBoard } from "@/features/units";
import { getUnitStock } from "@/features/units/server";
import { cn } from "@/lib/utils";
import { UnitDetail } from "../_components/unit-detail";

export const metadata: Metadata = { title: "Siteplan" };

const ACTION_LINK =
  "inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800";

export default async function SiteplanPage({ searchParams }: PageProps<"/portal/crm/siteplan">) {
  const user = await requirePortalUser(["owner", "admin", "marketing_manager", "marketing"]);
  const params = await searchParams;
  const requested = typeof params.proyek === "string" ? params.proyek : undefined;
  const [stock, leads, promos, offerRules] = await Promise.all([
    getUnitStock({}),
    listLeads(100),
    listActivePromos(),
    getOfferRules(),
  ]);
  const manager = user.roles.some((role) =>
    (UNIT_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const project =
    stock.projects.find((entry) => entry.id === requested) ??
    stock.projects.find((entry) => entry.siteplan) ??
    stock.projects[0];
  const units = project ? stock.units.filter((unit) => unit.projectId === project.id) : [];
  const marked = units.filter((unit) => unit.siteplanPoints);
  const counts = Object.fromEntries(
    UNIT_STATUSES.map((status) => [status, marked.filter((unit) => unit.status === status).length]),
  ) as Record<UnitStatus, number>;
  const context = {
    userId: user.id,
    manager,
    stock,
    leads: leads.map((lead) => ({ id: lead.id, name: lead.fullName })),
    promos,
    offerRules,
  };

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Siteplan"
        description="Posisi dan status setiap kavling."
        actions={
          manager && project ? (
            <Link href={`/portal/crm/siteplan/atur?proyek=${project.id}`} className={ACTION_LINK}>
              <Icon icon={PencilEdit01Icon} size={16} />
              Atur siteplan
            </Link>
          ) : undefined
        }
      />

      {stock.projects.length > 1 ? (
        <nav aria-label="Pilih proyek" className="flex flex-wrap gap-2">
          {stock.projects.map((entry) => (
            <Link
              key={entry.id}
              href={`/portal/crm/siteplan?proyek=${entry.id}`}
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

      {!project ? (
        <EmptyState
          title="Belum ada proyek"
          description="Proyek muncul setelah ditambahkan di CMS."
        />
      ) : !project.siteplan ? (
        <EmptyState
          title="Siteplan belum diunggah"
          description={
            manager
              ? "Unggah gambar siteplan, lalu tandai kavling."
              : "Siteplan muncul setelah diunggah manajer marketing."
          }
        />
      ) : (
        <section aria-labelledby="peta-siteplan" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="peta-siteplan" className="flex items-center gap-2 text-sm font-semibold">
              <Icon icon={MapsLocation01Icon} size={16} />
              {project.name}
            </h2>
            {manager && marked.length < units.length ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                {units.length - marked.length} unit belum ditandai.
              </p>
            ) : null}
          </div>
          <SiteplanBoard
            image={project.siteplan}
            alt={`Siteplan ${project.name}`}
            items={marked.map((unit) => ({
              id: unit.id,
              label: `Unit ${unit.code}`,
              status: unit.status,
              points: unit.siteplanPoints ?? [],
              title: `Unit ${unit.code}`,
              description: `${unit.projectName}${unit.typeName ? `, tipe ${unit.typeName}` : ""}`,
              detail: <UnitDetail unit={unit} context={context} />,
            }))}
          />
          <SiteplanLegend counts={counts} />
        </section>
      )}
    </div>
  );
}
