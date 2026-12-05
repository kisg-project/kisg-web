import { Calculator01Icon } from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import type { OfferRulesData, OfferUnit, Promo, SalesOffer } from "../queries";
import { OfferDialog, OfferPdfButton } from "./offer-dialogs";

function offerRows(offer: SalesOffer): [string, string][] {
  return [
    ["Unit", `${offer.unitCode}, ${offer.projectName}`],
    ["Cara bayar", PAYMENT_METHOD_LABEL[offer.method]],
    ["Harga unit", formatRupiah(offer.listPrice)],
    ...(offer.discount > 0
      ? ([[offer.promoName ?? "Promo", `- ${formatRupiah(offer.discount)}`]] satisfies [
          string,
          string,
        ][])
      : []),
    ["Harga akhir", formatRupiah(offer.finalPrice)],
    ...(offer.method === "kpr" || offer.method === "inhouse"
      ? ([["Uang muka", formatRupiah(offer.downPayment)]] satisfies [string, string][])
      : []),
    ...(offer.method === "kpr"
      ? ([
          [
            "Angsuran KPR",
            `${formatRupiah(offer.monthlyEstimate ?? 0)} per bulan, ${String(offer.kprTenorYears ?? 0)} tahun`,
          ],
        ] satisfies [string, string][])
      : []),
    ...(offer.months
      ? ([
          ["Angsuran", `${String(offer.months)} kali ${formatRupiah(offer.monthlyEstimate ?? 0)}`],
        ] satisfies [string, string][])
      : []),
    ["Berlaku sampai", formatDateWIB(offer.validUntil)],
    [
      "Dibuat",
      `${formatDateTimeWIB(offer.createdAt)}${offer.marketingName ? ` oleh ${offer.marketingName}` : ""}`,
    ],
  ];
}

export function OfferSection({
  lead,
  offers,
  units,
  promos,
  rules,
  canCreate,
  today,
}: {
  lead: { id: string; name: string };
  offers: readonly SalesOffer[];
  units: readonly OfferUnit[];
  promos: readonly Promo[];
  rules: OfferRulesData;
  canCreate: boolean;
  today: string;
}) {
  return (
    <section
      aria-labelledby="lead-penawaran"
      className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lead-penawaran" className="text-sm font-semibold">
          Penawaran
        </h2>
        {canCreate && units.length > 0 ? (
          <OfferDialog
            units={units}
            promos={promos}
            rules={rules}
            lead={lead}
            label={`Simulasi dan penawaran ${lead.name}`}
          />
        ) : null}
      </div>
      {offers.length === 0 ? (
        <EmptyState
          title="Belum ada penawaran"
          description={
            canCreate && units.length > 0
              ? "Hitung simulasi bayar, lalu simpan sebagai penawaran PDF."
              : "Penawaran dibuat dari unit yang masih tersedia."
          }
        />
      ) : (
        <ul aria-label="Daftar penawaran" className="grid gap-2">
          {offers.map((offer) => {
            const valid = offer.validUntil >= today;
            return (
              <DetailCard
                key={offer.id}
                itemLabel={`Penawaran ${offer.number}`}
                title={offer.number}
                meta={`${offer.unitCode}, ${PAYMENT_METHOD_LABEL[offer.method]}, ${formatRupiah(offer.finalPrice)}`}
                leading={
                  <span className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                    <Icon icon={Calculator01Icon} className="size-4" />
                  </span>
                }
                status={
                  <span
                    className={
                      valid
                        ? "rounded-full bg-success-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-success-800"
                        : "rounded-full bg-neutral-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-neutral-700"
                    }
                  >
                    {valid ? "Berlaku" : "Lewat masa berlaku"}
                  </span>
                }
                dialogTitle={`Penawaran ${offer.number}`}
                dialogDescription={`${offer.leadName}, unit ${offer.unitCode}`}
                dialogIcon={Calculator01Icon}
                actions={<OfferPdfButton offer={offer} />}
              >
                <DetailRows rows={offerRows(offer)} />
                <DetailSection title="Rincian pembayaran">
                  <ol aria-label={`Rincian ${offer.number}`} className="grid gap-1 text-xs">
                    {offer.lines.map((line) => (
                      <li
                        key={line.label}
                        className="flex justify-between gap-3 border-t border-(--line-strong) pt-1"
                      >
                        <span>
                          {line.label}
                          <span className="block text-[0.6875rem] text-muted-foreground">
                            {line.dueDate ? formatDateWIB(line.dueDate) : "Setelah akad kredit"}
                          </span>
                        </span>
                        <span className="tabular-nums">{formatRupiah(line.amount)}</span>
                      </li>
                    ))}
                  </ol>
                </DetailSection>
                {offer.note ? (
                  <DetailSection title="Catatan">
                    <p className="text-xs whitespace-pre-line">{offer.note}</p>
                  </DetailSection>
                ) : null}
              </DetailCard>
            );
          })}
        </ul>
      )}
    </section>
  );
}
