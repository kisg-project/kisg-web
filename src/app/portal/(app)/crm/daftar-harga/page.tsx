import type { Metadata } from "next";
import { Tag01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import {
  PRICE_LIST_CANCELLABLE,
  PRICE_LIST_EDITABLE,
  PRICE_LIST_STATUS_META,
  type PriceListStatus,
} from "@/config/price-lists";
import { UNIT_MANAGER_ROLES, UNIT_STATUS_META } from "@/config/units";
import { requirePortalUser } from "@/features/auth";
import {
  CancelPriceListButton,
  PriceListDialog,
  SubmitPriceListButton,
  type PriceListProject,
  type PriceListView,
} from "@/features/units";
import { getPriceListPreview, listPriceLists } from "@/features/units/server";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Daftar harga" };

const TONE: Record<(typeof PRICE_LIST_STATUS_META)[PriceListStatus]["tone"], string> = {
  neutral: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  warning: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
  info: "bg-info-50 text-info-800 dark:bg-info-950 dark:text-info-200",
  success: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
  danger: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
};

const PREVIEW: readonly PriceListStatus[] = ["draf", "ditolak", "menunggu", "disetujui"];

function StatusChip({ status }: { status: PriceListStatus }) {
  const meta = PRICE_LIST_STATUS_META[status];
  return (
    <span
      className={cn("rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold", TONE[meta.tone])}
    >
      {meta.label}
    </span>
  );
}

type Preview = Awaited<ReturnType<typeof getPriceListPreview>>;

function ListDetail({
  list,
  preview,
  manager,
  owner,
  projects,
  currentOf,
}: {
  list: PriceListView;
  preview: Preview | undefined;
  manager: boolean;
  owner: boolean;
  projects: readonly PriceListProject[];
  currentOf: Record<string, PriceListView | undefined>;
}) {
  const changed = preview?.filter(
    (row) =>
      (row.status === "tersedia" || row.status === "hold") &&
      row.newPrice !== null &&
      row.newPrice !== row.oldPrice,
  );
  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {[
          ["Status", PRICE_LIST_STATUS_META[list.status].label],
          ["Berlaku mulai", formatDateWIB(list.effectiveAt)],
          ["Tambahan hook", formatRupiah(list.hookSurcharge)],
          ["Tambahan depan taman", formatRupiah(list.gardenSurcharge)],
          ["Kelebihan tanah per m2", formatRupiah(list.excessLandPrice)],
          ["Diajukan", list.submittedByName ?? "-"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-1">
        <h3 className="text-xs font-semibold text-muted-foreground">Harga dasar per tipe</h3>
        <dl aria-label="Harga dasar per tipe" className="grid gap-1 text-sm">
          {list.items.map((item) => (
            <div key={item.unitTypeId} className="flex justify-between gap-3">
              <dt>{item.typeName}</dt>
              <dd className="font-medium tabular-nums">{formatRupiah(item.basePrice)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {list.overrides.length > 0 ? (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold text-muted-foreground">Harga khusus</h3>
          <dl aria-label="Harga khusus" className="grid gap-1 text-sm">
            {list.overrides.map((item) => (
              <div key={item.unitId} className="flex justify-between gap-3">
                <dt>{item.unitCode}</dt>
                <dd className="font-medium tabular-nums">{formatRupiah(item.price)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {list.note ? <p className="text-sm">Catatan: {list.note}</p> : null}
      {list.decidedByName && list.decidedAt ? (
        <p className="text-sm text-muted-foreground">
          {list.status === "ditolak" ? "Ditolak" : "Disetujui"} {list.decidedByName},{" "}
          {formatDateTimeWIB(list.decidedAt)}
          {list.decisionNote ? `. ${list.decisionNote}` : ""}
        </p>
      ) : null}
      {list.appliedAt ? (
        <p className="text-sm text-muted-foreground">
          Diterapkan {formatDateTimeWIB(list.appliedAt)}
        </p>
      ) : null}
      {changed ? (
        <div className="grid gap-1">
          <h3 className="text-xs font-semibold text-muted-foreground">
            Perubahan harga unit ({changed.length})
          </h3>
          {changed.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada harga unit yang berubah.</p>
          ) : (
            <ul aria-label="Perubahan harga unit" className="grid gap-1 text-sm">
              {changed.map((row) => (
                <li key={row.unitId} className="flex flex-wrap justify-between gap-x-3">
                  <span>
                    {row.unitCode}, {UNIT_STATUS_META[row.status].label.toLowerCase()}
                  </span>
                  <span className="tabular-nums">
                    {row.oldPrice ? formatRupiah(row.oldPrice) : "-"} menjadi{" "}
                    {formatRupiah(row.newPrice ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {manager ? (
        <div className="flex flex-wrap gap-2">
          {PRICE_LIST_EDITABLE.includes(list.status) ? (
            <>
              <PriceListDialog list={list} projects={projects} currentOf={currentOf} />
              <SubmitPriceListButton list={list} owner={owner} />
            </>
          ) : null}
          {PRICE_LIST_CANCELLABLE.includes(list.status) ? (
            <CancelPriceListButton list={list} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default async function PriceListPage() {
  const user = await requirePortalUser(["owner", "admin", "marketing_manager", "marketing"]);
  const manager = user.roles.some((role) =>
    (UNIT_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const owner = user.roles.includes("owner");
  const { lists, projects, history } = await listPriceLists();
  const open = lists.filter((list) => PREVIEW.includes(list.status));
  const previews = new Map(
    await Promise.all(
      open.map(async (list) => [list.id, await getPriceListPreview(list.id)] as const),
    ),
  );
  const currentOf: Record<string, PriceListView | undefined> = {};
  for (const list of lists) {
    if (list.status === "berlaku") currentOf[list.projectId] = list;
  }
  const groups = projects
    .map((project) => ({
      project,
      items: lists.filter((list) => list.projectId === project.id),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="tone-amber grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Daftar harga"
        description="Versi harga per proyek dan riwayat harga unit."
        actions={manager ? <PriceListDialog projects={projects} currentOf={currentOf} /> : null}
      />
      {groups.length === 0 ? (
        <EmptyState
          title="Belum ada daftar harga"
          description={
            manager
              ? "Buat daftar harga dari price list resmi."
              : "Daftar harga muncul setelah dibuat manajer marketing."
          }
        />
      ) : (
        groups.map(({ project, items }) => (
          <section key={project.id} aria-labelledby={`harga-${project.id}`} className="grid gap-2">
            <h2 id={`harga-${project.id}`} className="text-sm font-semibold">
              {project.name}
            </h2>
            <ul
              aria-label={`Daftar harga ${project.name}`}
              className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
            >
              {items.map((list) => (
                <DetailCard
                  key={list.id}
                  itemLabel={`Versi ${String(list.version)}`}
                  title={`Versi ${String(list.version)}: ${list.name}`}
                  meta={`Berlaku mulai ${formatDateWIB(list.effectiveAt)}`}
                  status={<StatusChip status={list.status} />}
                  leading={
                    <span className="bg-amber-100 text-amber-700 flex size-9 items-center justify-center rounded-full">
                      <Icon icon={Tag01Icon} className="size-4" />
                    </span>
                  }
                  dialogTitle={`Daftar harga versi ${String(list.version)}`}
                  dialogDescription={`${project.name}, ${list.name}`}
                  dialogIcon={Tag01Icon}
                >
                  <ListDetail
                    list={list}
                    preview={previews.get(list.id)}
                    manager={manager}
                    owner={owner}
                    projects={projects}
                    currentOf={currentOf}
                  />
                </DetailCard>
              ))}
            </ul>
          </section>
        ))
      )}
      <section aria-labelledby="riwayat-harga" className="grid gap-2">
        <h2 id="riwayat-harga" className="text-sm font-semibold">
          Riwayat harga unit
        </h2>
        {history.length === 0 ? (
          <EmptyState
            title="Belum ada perubahan harga"
            description="Setiap perubahan harga unit tercatat di sini."
          />
        ) : (
          <ul
            aria-label="Riwayat harga unit"
            className="grid divide-y divide-border rounded-xl border border-(--line-strong) bg-card"
          >
            {history.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-sm"
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-semibold">
                    {row.unitCode}
                    {row.projectName ? `, ${row.projectName}` : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {row.source}
                    {row.changedByName ? `, ${row.changedByName}` : ""},{" "}
                    {formatDateTimeWIB(row.changedAt)}
                  </span>
                </span>
                <span className="tabular-nums">
                  {row.oldPrice ? formatRupiah(row.oldPrice) : "-"} menjadi{" "}
                  {row.newPrice ? formatRupiah(row.newPrice) : "-"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
