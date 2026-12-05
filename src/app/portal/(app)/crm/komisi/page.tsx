import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckmarkBadge01Icon,
  Coins01Icon,
  MoneySend01Icon,
  PercentSquareIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { requirePortalUser } from "@/features/auth";
import {
  ApproveSalesPayoutButton,
  PaySalesPayoutDialog,
  RecomputeSalesCommissionButton,
  SALES_COMMISSION_FINANCE_ROLES,
  SALES_COMMISSION_ROLE_LABEL,
  SALES_COMMISSION_STAGE_LABEL,
  SALES_COMMISSION_STATUS_META,
  SALES_COMMISSION_VIEW_ROLES,
  SALES_PAYOUT_STATUS_META,
  SalesSchemeActiveButton,
  SalesSchemeDialog,
  salesSchemeTitle,
  type SalesScheme,
} from "@/features/sales";
import {
  listSalesCommissions,
  listSalesSchemeTargets,
  listSalesSchemes,
} from "@/features/sales/server";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Komisi tim" };

function schemeValue(scheme: SalesScheme): string {
  const value =
    scheme.basis === "persen"
      ? `${String(scheme.rate ?? 0).replace(".", ",")}% dari harga`
      : `${formatRupiah(scheme.amount ?? 0)} per unit`;
  return `${value}, ${String(scheme.firstShare)}% cair setelah konsumen bayar ${String(scheme.firstTriggerPercent)}%`;
}

export default async function SalesCommissionsPage() {
  const user = await requirePortalUser(SALES_COMMISSION_VIEW_ROLES);
  const owner = user.roles.includes("owner");
  const finance = user.roles.some((role) =>
    (SALES_COMMISSION_FINANCE_ROLES as readonly string[]).includes(role),
  );
  const [commissions, schemes, targets] = await Promise.all([
    listSalesCommissions(),
    listSalesSchemes(),
    owner ? listSalesSchemeTargets() : Promise.resolve({ projects: [], types: [] }),
  ]);
  const payouts = commissions.flatMap((item) => item.payouts);
  const sum = (status: string) =>
    payouts
      .filter((payout) => payout.status === status)
      .reduce((total, payout) => total + payout.amount, 0);
  const noScheme = commissions.filter((item) => item.status === "perlu_harga").length;

  return (
    <div className="tone-amber grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Komisi tim"
        description="Komisi marketing dan ketua tim dari setiap booking."
        actions={
          owner ? (
            <SalesSchemeDialog projects={targets.projects} types={targets.types} />
          ) : undefined
        }
      />
      <section aria-labelledby="ringkasan-komisi-tim" className="grid gap-3">
        <h2 id="ringkasan-komisi-tim" className="sr-only">
          Ringkasan komisi tim
        </h2>
        <StatStrip>
          <StatCard
            icon={Tag01Icon}
            tone="orange"
            label="Belum ada skema"
            value={String(noScheme)}
          />
          <StatCard
            icon={CheckmarkBadge01Icon}
            tone="amber"
            label="Perlu persetujuan"
            value={formatRupiah(sum("siap"))}
          />
          <StatCard
            icon={MoneySend01Icon}
            tone="blue"
            label="Siap ditransfer"
            value={formatRupiah(sum("disetujui"))}
          />
          <StatCard
            icon={Coins01Icon}
            tone="green"
            label="Sudah ditransfer"
            value={formatRupiah(sum("dibayar"))}
          />
        </StatStrip>
      </section>

      <section aria-labelledby="skema-komisi-tim" className="grid gap-3">
        <h2 id="skema-komisi-tim" className="text-sm font-semibold">
          Skema komisi
        </h2>
        {schemes.length === 0 ? (
          <EmptyState
            title="Belum ada skema komisi"
            description={
              owner
                ? "Tambah skema untuk marketing dan ketua tim, per proyek atau semua proyek."
                : "Skema komisi diatur Direktur Utama."
            }
          />
        ) : (
          <ul
            aria-label="Daftar skema komisi tim"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {schemes.map((scheme) => (
              <li
                key={scheme.id}
                aria-label={`Skema ${salesSchemeTitle(scheme)}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="bg-amber-100 text-amber-800 flex size-9 shrink-0 items-center justify-center rounded-full">
                    <Icon icon={PercentSquareIcon} className="size-4" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-[0.8125rem] font-semibold">
                      {salesSchemeTitle(scheme)}
                    </span>
                    <span className="text-xs text-muted-foreground">{schemeValue(scheme)}</span>
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {scheme.isActive ? null : (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-neutral-700">
                      Nonaktif
                    </span>
                  )}
                  {owner ? (
                    <>
                      {scheme.isActive ? (
                        <SalesSchemeDialog
                          scheme={scheme}
                          projects={targets.projects}
                          types={targets.types}
                        />
                      ) : null}
                      <SalesSchemeActiveButton scheme={scheme} />
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="daftar-komisi-tim" className="grid gap-3">
        <h2 id="daftar-komisi-tim" className="text-sm font-semibold">
          Komisi per booking
        </h2>
        {commissions.length === 0 ? (
          <EmptyState
            title="Belum ada komisi"
            description="Komisi muncul otomatis saat SPR booking disetujui."
          />
        ) : (
          <ul
            aria-label="Daftar komisi tim"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {commissions.map((item) => {
              const meta = SALES_COMMISSION_STATUS_META[item.status];
              const role = SALES_COMMISSION_ROLE_LABEL[item.role];
              const label = `${item.dealCode} ${role.toLowerCase()}`;
              const canRecompute =
                finance &&
                (item.status === "perlu_harga" || item.status === "berjalan") &&
                !item.payouts.some(
                  (payout) => payout.status === "disetujui" || payout.status === "dibayar",
                );
              return (
                <DetailCard
                  key={item.id}
                  itemLabel={`Komisi ${label}`}
                  title={`${item.dealCode}, ${item.userName}`}
                  meta={`${role}, unit ${item.unitCode}${item.gross !== null ? `, ${formatRupiah(item.gross)}` : ""}`}
                  leading={
                    <span className="bg-amber-100 text-amber-800 flex size-9 items-center justify-center rounded-full">
                      <Icon icon={Coins01Icon} className="size-4" />
                    </span>
                  }
                  status={
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        meta.tone,
                      )}
                    >
                      {meta.label}
                    </span>
                  }
                  dialogTitle={`Komisi ${label}`}
                  dialogDescription={`${item.userName}, ${item.projectName}`}
                  dialogIcon={Coins01Icon}
                  actions={
                    canRecompute ? (
                      <RecomputeSalesCommissionButton commissionId={item.id} label={label} />
                    ) : null
                  }
                >
                  <DetailRows
                    rows={[
                      ["Penerima", `${item.userName} (${role})`],
                      ["Unit", `${item.unitCode}, ${item.projectName}`],
                      ["Harga akhir", item.basePrice !== null ? formatRupiah(item.basePrice) : "-"],
                      ["Skema", item.schemeLabel ?? "Belum ada skema"],
                      ["Komisi", item.gross !== null ? formatRupiah(item.gross) : "-"],
                      [
                        "Booking",
                        <Link
                          key="booking"
                          href={`/portal/crm/booking/${item.dealId}`}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          Buka booking
                        </Link>,
                      ],
                    ]}
                  />
                  {item.payouts.length > 0 ? (
                    <DetailSection title="Termin komisi">
                      <ul aria-label={`Termin komisi ${label}`} className="grid gap-2">
                        {item.payouts.map((payout) => {
                          const status = SALES_PAYOUT_STATUS_META[payout.status];
                          const stage = SALES_COMMISSION_STAGE_LABEL[payout.stage];
                          return (
                            <li
                              key={payout.id}
                              aria-label={`${stage} ${label}`}
                              className="grid gap-2 rounded-lg border border-(--line-strong) p-3"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold">
                                  {stage} ({payout.share}%)
                                </span>
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-center text-[0.6875rem] font-semibold",
                                    status.tone,
                                  )}
                                >
                                  {payout.status === "menunggu" && payout.stage === "akad"
                                    ? "Menunggu akad"
                                    : status.label}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {formatRupiah(payout.amount)}
                                {payout.status === "menunggu" && payout.stage === "uang_muka"
                                  ? `, cair setelah konsumen bayar ${String(item.firstTriggerPercent ?? 0)}% dari harga`
                                  : ""}
                                {payout.status === "batal" && payout.cancelReason
                                  ? `, ${payout.cancelReason}`
                                  : ""}
                              </p>
                              {payout.status === "dibayar" ? (
                                <p className="text-xs text-muted-foreground">
                                  Ditransfer {payout.paidOn ? formatDateWIB(payout.paidOn) : "-"}
                                  {payout.transferRef ? `, ref ${payout.transferRef}` : ""}.{" "}
                                  {payout.hasProof ? (
                                    <a
                                      href={`/portal/crm/booking/bukti?booking=${item.dealId}&jenis=komisi&termin=${payout.id}`}
                                      target="_blank"
                                      rel="noopener"
                                      className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                                    >
                                      Lihat bukti
                                    </a>
                                  ) : null}
                                </p>
                              ) : null}
                              {(owner && payout.status === "siap") ||
                              (finance && payout.status === "disetujui") ? (
                                <div className="flex flex-wrap justify-end gap-2">
                                  {owner && payout.status === "siap" ? (
                                    <ApproveSalesPayoutButton
                                      payoutId={payout.id}
                                      label={label}
                                      stage={payout.stage}
                                    />
                                  ) : null}
                                  {finance && payout.status === "disetujui" ? (
                                    <PaySalesPayoutDialog
                                      payoutId={payout.id}
                                      dealId={item.dealId}
                                      label={label}
                                      stage={payout.stage}
                                      amount={formatRupiah(payout.amount)}
                                    />
                                  ) : null}
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </DetailSection>
                  ) : null}
                </DetailCard>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
