import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { UNIT_POSITION_LABEL, UNIT_STATUS_META } from "@/config/units";
import {
  listAvailableUnits,
  listSellingProjects,
  requireAgentUser,
} from "@/features/agents/server";
import { getProjectSiteplan, ProjectSiteplan } from "@/features/projects";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Unit tersedia" };

export default async function AgentUnitsPage({ searchParams }: PageProps<"/agen/unit">) {
  await requireAgentUser();
  const params = await searchParams;
  const projects = await listSellingProjects();
  const selected =
    typeof params.proyek === "string" && projects.some((project) => project.id === params.proyek)
      ? params.proyek
      : undefined;
  const mapProject =
    projects.find((project) => project.id === selected) ??
    (projects.length === 1 ? projects[0] : undefined);
  const [units, siteplan] = await Promise.all([
    listAvailableUnits(selected),
    mapProject ? getProjectSiteplan(mapProject.id) : null,
  ]);
  const chip =
    "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold";
  return (
    <div className="tone-green grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Unit tersedia"
        description={`${String(units.length)} unit siap dipasarkan.`}
      />
      {projects.length > 1 ? (
        <nav aria-label="Saring proyek" className="flex flex-wrap gap-2">
          <Link
            href="/agen/unit"
            aria-current={selected ? undefined : "page"}
            className={cn(chip, !selected && "bg-primary-700 text-white")}
          >
            Semua proyek
          </Link>
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/agen/unit?proyek=${project.id}`}
              aria-current={selected === project.id ? "page" : undefined}
              className={cn(chip, selected === project.id && "bg-primary-700 text-white")}
            >
              {project.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {mapProject && siteplan ? (
        <section aria-labelledby="agen-siteplan" className="grid gap-3">
          <h2 id="agen-siteplan" className="text-sm font-semibold">
            Siteplan {mapProject.name}
          </h2>
          <ProjectSiteplan
            image={siteplan.image}
            projectName={mapProject.name}
            units={siteplan.units.map((unit) => ({
              id: unit.id,
              code: unit.code,
              status: unit.status,
              points: unit.points,
              rows: [
                ["Status", UNIT_STATUS_META[unit.status].label],
                ["Tipe", unit.typeName ?? "-"],
                [
                  "Luas tanah / bangunan",
                  `${String(unit.landArea ?? "-")} / ${String(unit.buildingArea ?? "-")} m2`,
                ],
                [
                  "Harga",
                  unit.status === "tersedia" && unit.price ? formatRupiah(unit.price) : "-",
                ],
              ],
              whatsapp: null,
            }))}
          />
        </section>
      ) : null}
      {units.length === 0 ? (
        <EmptyState
          title="Belum ada unit tersedia"
          description="Unit baru muncul di sini begitu dibuka untuk dijual."
        />
      ) : (
        <ul aria-label="Daftar unit tersedia" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {units.map((unit) => (
            <li
              key={unit.id}
              aria-label={`Unit ${unit.code}`}
              className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {unit.code}
                  {unit.cluster ? (
                    <span className="font-normal text-muted-foreground">, {unit.cluster}</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {unit.projectName}
                  {unit.typeName ? `, tipe ${unit.typeName}` : ""}
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-x-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Harga</dt>
                  <dd className="font-semibold tabular-nums">
                    {unit.price ? formatRupiah(unit.price) : "Hubungi marketing"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">LT / LB</dt>
                  <dd className="tabular-nums">
                    {unit.landArea ?? "-"} / {unit.buildingArea ?? "-"} m2
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Posisi</dt>
                  <dd>{UNIT_POSITION_LABEL[unit.position]}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
