import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckmarkCircle02Icon,
  Home04Icon,
  LockIcon,
  MapsLocation01Icon,
  Money03Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  UNIT_MANAGER_ROLES,
  UNIT_STATUS_META,
  UNIT_STATUSES,
  type UnitStatus,
} from "@/config/units";
import { requirePortalUser } from "@/features/auth";
import { listLeads } from "@/features/crm/server";
import { UnitDialog, UnitSettingsDialog } from "@/features/units";
import { getUnitStock } from "@/features/units/server";
import { getOfferRules, listActivePromos } from "@/features/sales/server";
import { formatRupiah } from "@/lib/format";
import { UnitDetail } from "../_components/unit-detail";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Stok unit" };

const TONE: Record<UnitStatus, string> = {
  tersedia: "bg-success-100 text-success-800",
  hold: "bg-warning-100 text-warning-800",
  booking: "bg-info-100 text-info-800",
  terjual: "bg-danger-100 text-danger-700",
};

function isStatus(value: unknown): value is UnitStatus {
  return typeof value === "string" && (UNIT_STATUSES as readonly string[]).includes(value);
}

export default async function UnitStockPage({ searchParams }: PageProps<"/portal/crm/unit">) {
  const user = await requirePortalUser(["owner", "admin", "marketing_manager", "marketing"]);
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : undefined;
  const projectId = typeof params.proyek === "string" ? params.proyek : undefined;
  const [stock, leads, promos, offerRules] = await Promise.all([
    getUnitStock({ projectId, status }),
    listLeads(100),
    listActivePromos(),
    getOfferRules(),
  ]);
  const manager = user.roles.some((role) =>
    (UNIT_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const canSetRules = user.roles.includes("owner") || user.roles.includes("admin");
  const context = {
    userId: user.id,
    manager,
    stock,
    leads: leads.map((lead) => ({ id: lead.id, name: lead.fullName })),
    promos,
    offerRules,
  };
  const href = (next: { status?: UnitStatus | null }) => {
    const query = new URLSearchParams();
    if (projectId) query.set("proyek", projectId);
    const nextStatus = next.status === undefined ? status : next.status;
    if (nextStatus) query.set("status", nextStatus);
    const text = query.toString();
    return text ? `/portal/crm/unit?${text}` : "/portal/crm/unit";
  };

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Stok unit"
        description="Status, harga, dan hold setiap unit."
        actions={
          <>
            <Link
              href="/portal/crm/siteplan"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Icon icon={MapsLocation01Icon} size={16} />
              Siteplan
            </Link>
            <Link
              href="/portal/crm/tipe-unit"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Icon icon={Home04Icon} size={16} />
              Tipe unit
            </Link>
            <Link
              href="/portal/crm/daftar-harga"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Icon icon={Tag01Icon} size={16} />
              Daftar harga
            </Link>
            {canSetRules ? (
              <UnitSettingsDialog
                hours={stock.settings.holdHours}
                maxHolds={stock.settings.maxHoldsPerPerson}
                bookingFee={stock.settings.bookingFee}
                proofHours={stock.settings.bookingProofHours}
              />
            ) : null}
            {manager ? <UnitDialog projects={stock.projects} types={stock.types} /> : null}
          </>
        }
      />

      <section aria-labelledby="ringkasan-stok" className="grid gap-3">
        <h2 id="ringkasan-stok" className="sr-only">
          Ringkasan stok
        </h2>
        <StatStrip columns={5}>
          <StatCard
            icon={CheckmarkCircle02Icon}
            tone="green"
            label="Tersedia"
            value={String(stock.summary.tersedia)}
            href={href({ status: "tersedia" })}
          />
          <StatCard
            icon={LockIcon}
            tone="orange"
            label="Hold"
            value={String(stock.summary.hold)}
            href={href({ status: "hold" })}
          />
          <StatCard
            icon={Tag01Icon}
            tone="blue"
            label="Booking"
            value={String(stock.summary.booking)}
            href={href({ status: "booking" })}
          />
          <StatCard
            icon={Home04Icon}
            tone="violet"
            label="Terjual"
            value={String(stock.summary.terjual)}
            href={href({ status: "terjual" })}
          />
          <StatCard
            icon={Money03Icon}
            tone="green"
            label="Nilai persediaan"
            value={formatRupiah(stock.summary.inventoryValue)}
            href={href({ status: null })}
          />
        </StatStrip>
      </section>

      <nav aria-label="Saring status" className="flex flex-wrap gap-2">
        <Link
          href={href({ status: null })}
          aria-current={status ? undefined : "page"}
          className={cn(
            "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold",
            !status && "bg-primary-700 text-white",
          )}
        >
          Semua
        </Link>
        {UNIT_STATUSES.map((item) => (
          <Link
            key={item}
            href={href({ status: item })}
            aria-current={status === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold",
              status === item && "bg-primary-700 text-white",
            )}
          >
            {UNIT_STATUS_META[item].label}
          </Link>
        ))}
      </nav>

      {stock.units.length === 0 ? (
        <EmptyState
          title={status ? "Tidak ada unit dengan status ini" : "Belum ada unit"}
          description={
            manager
              ? "Tambah unit sesuai daftar kavling resmi."
              : "Unit muncul setelah ditambahkan manajer marketing."
          }
        />
      ) : (
        <ul
          aria-label="Daftar unit"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {stock.units.map((unit) => (
            <DetailCard
              key={unit.id}
              itemLabel={`Unit ${unit.code}`}
              title={unit.cluster ? `${unit.code}, ${unit.cluster}` : unit.code}
              meta={`${unit.projectName}, ${unit.price ? formatRupiah(unit.price) : "harga belum diisi"}`}
              leading={
                <span className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                  <Icon icon={Home04Icon} className="size-4" />
                </span>
              }
              status={
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                    TONE[unit.status],
                  )}
                >
                  {UNIT_STATUS_META[unit.status].label}
                </span>
              }
              dialogTitle={`Unit ${unit.code}`}
              dialogDescription={`${unit.projectName}${unit.typeName ? `, tipe ${unit.typeName}` : ""}`}
              dialogIcon={Home04Icon}
            >
              <UnitDetail unit={unit} context={context} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
