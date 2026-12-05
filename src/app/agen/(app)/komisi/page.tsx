import type { Metadata } from "next";
import { Clock01Icon, Coins01Icon, MoneySend01Icon } from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  COMMISSION_BASIS_LABEL,
  COMMISSION_STAGE_LABEL,
  COMMISSION_STATUS_META,
  PAYOUT_STATUS_META,
} from "@/features/agents";
import {
  listCommissionSchemes,
  listMyCommissions,
  requireAgentUser,
} from "@/features/agents/server";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Komisi saya" };

export default async function AgentCommissionPage() {
  await requireAgentUser();
  const [commissions, schemes] = await Promise.all([listMyCommissions(), listCommissionSchemes()]);
  const payouts = commissions.flatMap((item) => item.payouts);
  const total = (statuses: readonly string[]) =>
    payouts
      .filter((payout) => statuses.includes(payout.status))
      .reduce((sum, payout) => sum + payout.net, 0);
  const active = schemes.filter((scheme) => scheme.isActive);
  return (
    <div className="tone-amber grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Komisi saya" description="Komisi dihitung setelah konsumen booking." />
      <section aria-labelledby="ringkasan-komisi-agen" className="grid gap-3">
        <h2 id="ringkasan-komisi-agen" className="sr-only">
          Ringkasan komisi
        </h2>
        <StatStrip columns={3}>
          <StatCard
            icon={Clock01Icon}
            tone="orange"
            label="Menunggu akad"
            value={formatRupiah(total(["menunggu"]))}
          />
          <StatCard
            icon={MoneySend01Icon}
            tone="blue"
            label="Sedang diproses"
            value={formatRupiah(total(["siap", "disetujui"]))}
          />
          <StatCard
            icon={Coins01Icon}
            tone="green"
            label="Sudah ditransfer"
            value={formatRupiah(total(["dibayar"]))}
          />
        </StatStrip>
      </section>

      {commissions.length === 0 ? (
        <EmptyState
          title="Belum ada komisi"
          description="Komisi muncul di sini saat konsumen Anda membayar booking fee."
        />
      ) : (
        <ul aria-label="Daftar komisi" className="grid gap-3 lg:grid-cols-2">
          {commissions.map((item) => {
            const meta = COMMISSION_STATUS_META[item.status];
            const label = item.leadName ?? "Konsumen";
            return (
              <li
                key={item.id}
                aria-label={`Komisi ${label}`}
                className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{label}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.gross !== null
                        ? `Komisi bruto ${formatRupiah(item.gross)}`
                        : "Menunggu harga jual dari KIS Group"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      meta.tone,
                    )}
                  >
                    {meta.label}
                  </span>
                </div>
                {item.payouts.map((payout) => {
                  const status = PAYOUT_STATUS_META[payout.status];
                  return (
                    <div
                      key={payout.id}
                      className="grid gap-1 rounded-lg border border-dashed border-(--line-strong) p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{COMMISSION_STAGE_LABEL[payout.stage]}</span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                            status.tone,
                          )}
                        >
                          {status.label}
                        </span>
                      </div>
                      <p className="text-muted-foreground tabular-nums">
                        Bruto {formatRupiah(payout.gross)}, PPh {formatRupiah(payout.pph)}, diterima{" "}
                        <span className="font-semibold text-foreground">
                          {formatRupiah(payout.net)}
                        </span>
                      </p>
                      {payout.status === "dibayar" ? (
                        <p className="text-muted-foreground">
                          Ditransfer {payout.paidOn ? formatDateWIB(payout.paidOn) : "-"}.{" "}
                          {payout.hasProof ? (
                            <a
                              href={`komisi/bukti?termin=${payout.id}`}
                              target="_blank"
                              rel="noopener"
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              Lihat bukti transfer
                            </a>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="skema-komisi" className="grid gap-3">
        <h2 id="skema-komisi" className="text-sm font-semibold">
          Skema komisi
        </h2>
        {active.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Skema komisi belum diumumkan. Hubungi marketing KIS Group.
          </p>
        ) : (
          <ul aria-label="Skema komisi berlaku" className="grid gap-2 sm:grid-cols-2">
            {active.map((scheme) => (
              <li
                key={scheme.id}
                className="grid gap-0.5 rounded-xl border border-(--line-strong) bg-card p-3 text-xs"
              >
                <span className="text-sm font-semibold">
                  {scheme.projectName ?? "Semua proyek"}
                  {scheme.unitTypeName ? `, tipe ${scheme.unitTypeName}` : ""}
                </span>
                <span>
                  {scheme.basis === "persen"
                    ? `${String(scheme.rate ?? 0).replace(".", ",")}% dari harga jual`
                    : `${formatRupiah(scheme.amount ?? 0)} per unit`}
                </span>
                <span className="text-muted-foreground">
                  {COMMISSION_BASIS_LABEL[scheme.basis]}. {scheme.bookingShare}% saat booking,{" "}
                  {100 - scheme.bookingShare}% saat akad.
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
