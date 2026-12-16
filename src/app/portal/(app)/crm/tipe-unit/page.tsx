import type { Metadata } from "next";
import Image from "next/image";
import { Home04Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { UNIT_MANAGER_ROLES } from "@/config/units";
import { requirePortalUser } from "@/features/auth";
import {
  FloorPlanUpload,
  RemoveFloorPlanButton,
  RemoveUnitTypeButton,
  UnitTypeDialog,
  type ManagedUnitType,
} from "@/features/units";
import { listUnitTypes } from "@/features/units/server";
import { formatRupiah } from "@/lib/format";

export const metadata: Metadata = { title: "Tipe unit" };

function List({ label, items }: { label: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid gap-1">
      <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
      <ul aria-label={label} className="grid gap-0.5 text-sm">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function TypeDetail({
  type,
  manager,
  projects,
}: {
  type: ManagedUnitType;
  manager: boolean;
  projects: readonly { id: string; name: string }[];
}) {
  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {[
          ["Luas tanah / bangunan", `${String(type.landArea)} / ${String(type.buildingArea)} m2`],
          ["Kamar tidur / mandi", `${String(type.bedrooms)} / ${String(type.bathrooms)}`],
          ["Lantai", String(type.floors)],
          ["Harga mulai", type.priceFrom ? formatRupiah(type.priceFrom) : "-"],
          ["Harga di website", type.showPrice ? "Tampil" : "Disembunyikan"],
          ["Unit terdaftar", String(type.unitCount)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {type.materials.length > 0 ? (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold text-muted-foreground">Spesifikasi bangunan</h3>
          <dl aria-label="Spesifikasi bangunan" className="grid gap-1 text-sm">
            {type.materials.map((item) => (
              <div key={item.label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
                <dt className="text-muted-foreground">{item.label}</dt>
                <dd className="font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      <List label="Fasilitas unit" items={type.features} />
      <div className="grid gap-4 sm:grid-cols-2">
        <List label="Harga sudah termasuk" items={type.priceIncludes} />
        <List label="Belum termasuk" items={type.priceExcludes} />
      </div>
      <div className="grid gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground">Denah</h3>
        {type.floorPlan ? (
          <Image
            src={type.floorPlan.url}
            alt={`Denah ${type.name}`}
            width={type.floorPlan.width}
            height={type.floorPlan.height}
            sizes="(min-width: 640px) 32rem, 100vw"
            className="h-auto w-full rounded-lg border border-(--line-strong) bg-white"
          />
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada denah.</p>
        )}
      </div>
      {manager ? (
        <div className="flex flex-wrap gap-2">
          <UnitTypeDialog type={type} projects={projects} />
          <FloorPlanUpload type={type} />
          {type.floorPlan ? <RemoveFloorPlanButton type={type} /> : null}
          <RemoveUnitTypeButton type={type} />
        </div>
      ) : null}
    </div>
  );
}

export default async function UnitTypesPage() {
  const user = await requirePortalUser(["owner", "admin", "marketing_manager", "marketing"]);
  const manager = user.roles.some((role) =>
    (UNIT_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const { types, projects } = await listUnitTypes();
  const groups = projects
    .map((project) => ({ project, items: types.filter((type) => type.projectId === project.id) }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Tipe unit"
        description="Spesifikasi, fasilitas, dan denah setiap tipe."
        actions={manager ? <UnitTypeDialog projects={projects} /> : null}
      />
      {groups.length === 0 ? (
        <EmptyState
          title="Belum ada tipe unit"
          description={
            manager
              ? "Tambah tipe sesuai brosur resmi."
              : "Tipe muncul setelah ditambahkan manajer marketing."
          }
        />
      ) : (
        groups.map(({ project, items }) => (
          <section key={project.id} aria-labelledby={`tipe-${project.id}`} className="grid gap-2">
            <h2 id={`tipe-${project.id}`} className="text-sm font-semibold">
              {project.name}
            </h2>
            <ul
              aria-label={`Tipe unit ${project.name}`}
              className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
            >
              {items.map((type) => (
                <DetailCard
                  key={type.id}
                  itemLabel={`Tipe ${type.name}`}
                  title={type.name}
                  meta={`${String(type.landArea)}/${String(type.buildingArea)} m2, ${String(type.bedrooms)} KT, ${type.floorPlan ? "ada denah" : "tanpa denah"}`}
                  leading={
                    <span className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                      <Icon icon={Home04Icon} className="size-4" />
                    </span>
                  }
                  dialogTitle={`Tipe ${type.name}`}
                  dialogDescription={project.name}
                  dialogIcon={Home04Icon}
                >
                  <TypeDetail type={type} manager={manager} projects={projects} />
                </DetailCard>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
