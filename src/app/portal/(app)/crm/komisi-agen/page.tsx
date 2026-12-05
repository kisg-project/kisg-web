import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckmarkBadge01Icon,
  Coins01Icon,
  MoneySend01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  AGENT_CLAIM_VIEW_ROLES,
  ApprovePayoutButton,
  COMMISSION_STAGE_LABEL,
  COMMISSION_STATUS_META,
  PAYOUT_STATUS_META,
  PayPayoutDialog,
  PriceCommissionDialog,
} from "@/features/agents";
import { getAgentRanking, getAgentSettings, listCommissions } from "@/features/agents/server";
import { requirePortalUser } from "@/features/auth";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Komisi agen" };

export default async function AgentCommissionsPage() {
  const user = await requirePortalUser(AGENT_CLAIM_VIEW_ROLES);
  const settings = await getAgentSettings();
  if (!settings.enabled) notFound();
  const [commissions, ranking] = await Promise.all([listCommissions(), getAgentRanking()]);
  const owner = user.roles.includes("owner");
  const finance = owner || user.roles.includes("finance");
  const payouts = commissions.flatMap((item) => item.payouts);
  const sum = (status: string) =>
    payouts
      .filter((payout) => payout.status === status)
      .reduce((total, payout) => total + payout.net, 0);
  const needPrice = commissions.filter((item) => item.status === "perlu_harga").length;
  return (
    <div className="tone-amber grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Komisi agen" description="Komisi dari konsumen agen yang sudah booking." />
      <section aria-labelledby="ringkasan-komisi" className="grid gap-3">
        <h2 id="ringkasan-komisi" className="sr-only">
          Ringkasan komisi
        </h2>
        <StatStrip>
          <StatCard
            icon={Tag01Icon}
            tone="orange"
            label="Perlu harga jual"
            value={String(needPrice)}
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

      {commissions.length === 0 ? (
        <EmptyState
          title="Belum ada komisi"
          description="Komisi muncul otomatis saat konsumen agen membayar booking fee."
        />
      ) : (
        <ul
          aria-label="Daftar komisi agen"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {commissions.map((item) => {
            const meta = COMMISSION_STATUS_META[item.status];
            const label = item.leadName ?? "konsumen";
            const canPrice =
              finance &&
              (item.status === "perlu_harga" || item.status === "berjalan") &&
              !item.payouts.some(
                (payout) => payout.status === "disetujui" || payout.status === "dibayar",
              );
            return (
              <DetailCard
                key={item.id}
                title={item.leadName ?? "Konsumen tim lain"}
                meta={`${item.agentName} (${item.agentCode})${item.gross ? `, ${formatRupiah(item.gross)}` : ""}`}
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
                dialogDescription={`${item.agentName} (${item.agentCode})`}
                dialogIcon={Coins01Icon}
                actions={
                  canPrice ? (
                    <PriceCommissionDialog
                      commissionId={item.id}
                      label={label}
                      salePrice={item.salePrice}
                      unitCode={item.unitCode}
                    />
                  ) : null
                }
              >
                <DetailRows
                  rows={[
                    ["Status", meta.label],
                    ["Skema", item.schemeLabel ?? "Belum ada skema"],
                    [
                      "Harga jual",
                      item.salePrice
                        ? `${formatRupiah(item.salePrice)}${item.unitCode ? `, unit ${item.unitCode}` : ""}`
                        : "Belum ditetapkan",
                    ],
                    ["Komisi bruto", item.gross ? formatRupiah(item.gross) : "-"],
                    [
                      "Konsumen",
                      item.leadName ? (
                        <Link
                          key="lead"
                          href={`/portal/crm/${item.leadId}`}
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          Buka data lead
                        </Link>
                      ) : (
                        "Konsumen tim lain"
                      ),
                    ],
                  ]}
                />
                {item.payouts.length > 0 ? (
                  <DetailSection title="Termin komisi">
                    <ul aria-label={`Termin komisi ${label}`} className="grid gap-2">
                      {item.payouts.map((payout) => {
                        const status = PAYOUT_STATUS_META[payout.status];
                        return (
                          <li
                            key={payout.id}
                            aria-label={`${COMMISSION_STAGE_LABEL[payout.stage]} ${label}`}
                            className="grid gap-2 rounded-lg border border-(--line-strong) p-3"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold">
                                {COMMISSION_STAGE_LABEL[payout.stage]} ({payout.share}%)
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                                  status.tone,
                                )}
                              >
                                {status.label}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              Bruto {formatRupiah(payout.gross)}, PPh{" "}
                              {String(payout.pphRate).replace(".", ",")}% {formatRupiah(payout.pph)}
                              , diterima{" "}
                              <span className="font-semibold text-foreground">
                                {formatRupiah(payout.net)}
                              </span>
                            </p>
                            {payout.status === "dibayar" ? (
                              <p className="text-xs text-muted-foreground">
                                Ditransfer {payout.paidOn ? formatDateWIB(payout.paidOn) : "-"}
                                {payout.transferRef ? `, ref ${payout.transferRef}` : ""}.{" "}
                                {payout.hasProof ? (
                                  <a
                                    href={`/portal/crm/komisi-agen/bukti?termin=${payout.id}`}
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
                                  <ApprovePayoutButton
                                    payoutId={payout.id}
                                    label={label}
                                    stage={payout.stage}
                                  />
                                ) : null}
                                {finance && payout.status === "disetujui" ? (
                                  <PayPayoutDialog
                                    payoutId={payout.id}
                                    label={label}
                                    stage={payout.stage}
                                    net={formatRupiah(payout.net)}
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

      <section aria-labelledby="peringkat-agen" className="grid gap-3">
        <h2 id="peringkat-agen" className="text-sm font-semibold">
          Peringkat agen
        </h2>
        {ranking.length === 0 ? (
          <EmptyState
            title="Belum ada data agen"
            description="Peringkat muncul setelah agen mendaftarkan konsumen."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-(--line-strong) bg-card">
            <table className="w-full min-w-[36rem] text-xs">
              <thead className="bg-(--band-soft) text-left">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Agen
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Konsumen
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Closing
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Konversi
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Komisi bruto
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    Sudah ditransfer
                  </th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((row) => (
                  <tr key={row.agentId} className="border-t border-(--line-strong)">
                    <td className="px-3 py-2">
                      {row.name} <span className="text-muted-foreground">({row.code})</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.claims}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.closing}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.conversion}%</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(row.gross)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupiah(row.paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
