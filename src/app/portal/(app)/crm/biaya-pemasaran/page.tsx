import type { Metadata } from "next";
import { Calendar03Icon, Invoice03Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { requirePortalUser } from "@/features/auth";
import {
  CRM_REPORT_ROLES,
  DeleteSpendButton,
  recentMonths,
  SPEND_EDIT_ROLES,
  SpendDialog,
  spendTitle,
} from "@/features/reports";
import { listMarketingSpends, listReportProjects } from "@/features/reports/server";
import { formatRupiah, toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Biaya pemasaran" };

export default async function MarketingSpendPage() {
  const user = await requirePortalUser(CRM_REPORT_ROLES);
  const canEdit = user.roles.some((role) => (SPEND_EDIT_ROLES as readonly string[]).includes(role));
  const months = recentMonths(toJakartaDateString(new Date()), 12);
  const [spends, projects] = await Promise.all([
    listMarketingSpends(months.at(-1) ?? ""),
    canEdit ? listReportProjects() : Promise.resolve([]),
  ]);
  const thisMonth = spends
    .filter((item) => item.month === months[0])
    .reduce((sum, item) => sum + item.amount, 0);
  const year = spends.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title="Biaya pemasaran"
        description="Biaya iklan dan promosi per bulan untuk laporan CRM."
        actions={canEdit ? <SpendDialog projects={projects} months={months} /> : undefined}
      />
      <StatStrip>
        <StatCard
          icon={Calendar03Icon}
          tone="orange"
          label="Bulan ini"
          value={formatRupiah(thisMonth)}
        />
        <StatCard
          icon={Megaphone01Icon}
          tone="amber"
          label="12 bulan terakhir"
          value={formatRupiah(year)}
        />
      </StatStrip>
      <section aria-labelledby="daftar-biaya" className="grid gap-3">
        <h2 id="daftar-biaya" className="text-sm font-semibold">
          Biaya tercatat
        </h2>
        {spends.length === 0 ? (
          <EmptyState
            title="Belum ada biaya pemasaran"
            description={
              canEdit
                ? "Catat biaya iklan per bulan supaya biaya per lead dan per pembeli terhitung."
                : "Biaya dicatat Direktur Utama atau manajer marketing."
            }
          />
        ) : (
          <ul
            aria-label="Daftar biaya pemasaran"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {spends.map((item) => {
              const title = spendTitle(item);
              return (
                <li
                  key={item.id}
                  aria-label={`Biaya ${title}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="text-orange-800 flex size-9 shrink-0 items-center justify-center rounded-full bg-orange-100">
                      <Icon icon={Invoice03Icon} className="size-4" />
                    </span>
                    <span className="grid min-w-0 gap-0.5">
                      <span className="text-[0.8125rem] font-semibold">{title}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatRupiah(item.amount)}
                        {item.note ? `, ${item.note}` : ""}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    {item.isAuto ? (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                        Otomatis
                      </span>
                    ) : canEdit ? (
                      <>
                        <SpendDialog spend={item} projects={projects} months={months} />
                        <DeleteSpendButton spend={item} />
                      </>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
