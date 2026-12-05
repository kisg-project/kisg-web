import type { Metadata } from "next";
import {
  Calendar03Icon,
  CheckmarkCircle02Icon,
  DiscountTag01Icon,
  PercentSquareIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { PROMO_VIEW_ROLES } from "@/config/sales";
import { todayWib } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";
import { DiscountLimitsDialog, PromoDialog, promoLabel } from "@/features/sales";
import { getDiscountLimits, listPromoProjects, listPromos } from "@/features/sales/server";
import { formatDateWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Promo" };

const percentText = (value: number | null) =>
  value === null ? "Belum diatur" : `${String(value).replace(".", ",")}%`;

export default async function PromoPage() {
  const user = await requirePortalUser(PROMO_VIEW_ROLES);
  const owner = user.roles.includes("owner") || user.roles.includes("admin");
  const [promos, limits, projects] = await Promise.all([
    listPromos(),
    getDiscountLimits(),
    owner ? listPromoProjects() : Promise.resolve([]),
  ]);
  const today = todayWib();
  const stateOf = (promo: (typeof promos)[number]) =>
    !promo.isActive
      ? { label: "Nonaktif", tone: "bg-neutral-100 text-neutral-700" }
      : promo.endsOn < today
        ? { label: "Berakhir", tone: "bg-neutral-100 text-neutral-700" }
        : promo.startsOn > today
          ? { label: "Belum mulai", tone: "bg-info-100 text-info-800" }
          : { label: "Berlaku", tone: "bg-success-100 text-success-800" };
  const running = promos.filter((promo) => stateOf(promo).label === "Berlaku").length;
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Promo"
        description="Program promo dan batas diskon per peran."
        actions={
          owner ? (
            <div className="flex flex-wrap gap-2">
              <DiscountLimitsDialog limits={limits} />
              <PromoDialog projects={projects} />
            </div>
          ) : undefined
        }
      />
      <section aria-labelledby="ringkasan-promo" className="grid gap-3">
        <h2 id="ringkasan-promo" className="sr-only">
          Ringkasan promo
        </h2>
        <StatStrip>
          <StatCard
            icon={CheckmarkCircle02Icon}
            tone="green"
            label="Promo berlaku"
            value={String(running)}
          />
          <StatCard
            icon={DiscountTag01Icon}
            tone="orange"
            label="Semua promo"
            value={String(promos.length)}
          />
          <StatCard
            icon={UserGroupIcon}
            tone="blue"
            label="Batas marketing"
            value={percentText(limits.maxMarketing)}
          />
          <StatCard
            icon={UserGroupIcon}
            tone="violet"
            label="Batas manajer"
            value={percentText(limits.maxManager)}
          />
        </StatStrip>
      </section>

      <section aria-labelledby="daftar-promo" className="grid gap-3">
        <h2 id="daftar-promo" className="text-sm font-semibold">
          Program promo
        </h2>
        {promos.length === 0 ? (
          <EmptyState
            icon={PercentSquareIcon}
            title="Belum ada promo"
            description={
              owner
                ? "Buat promo supaya marketing bisa memakainya di booking."
                : "Promo dibuat owner."
            }
            action={owner ? <PromoDialog projects={projects} /> : undefined}
          />
        ) : (
          <ul
            aria-label="Daftar promo"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {promos.map((promo) => {
              const state = stateOf(promo);
              return (
                <DetailCard
                  key={promo.id}
                  itemLabel={`Promo ${promo.name}`}
                  title={promoLabel(promo)}
                  meta={`${promo.projectName ?? "Semua proyek"}, sampai ${formatDateWIB(promo.endsOn)}`}
                  leading={
                    <span className="flex size-9 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                      <Icon icon={DiscountTag01Icon} className="size-4" />
                    </span>
                  }
                  status={
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        state.tone,
                      )}
                    >
                      {state.label}
                    </span>
                  }
                  dialogTitle={`Promo ${promo.name}`}
                  dialogIcon={Calendar03Icon}
                  actions={owner ? <PromoDialog promo={promo} projects={projects} /> : undefined}
                >
                  <DetailRows
                    rows={[
                      ["Potongan", promoLabel(promo).slice(promo.name.length + 2)],
                      ["Berlaku untuk", promo.projectName ?? "Semua proyek"],
                      ["Mulai", formatDateWIB(promo.startsOn)],
                      ["Berakhir", formatDateWIB(promo.endsOn)],
                      ["Status", state.label],
                    ]}
                  />
                </DetailCard>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
