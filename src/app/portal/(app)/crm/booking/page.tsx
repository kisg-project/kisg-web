import type { Metadata } from "next";
import Link from "next/link";
import {
  Agreement01Icon,
  CheckmarkBadge01Icon,
  Clock01Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  BOOKING_FEE_STATUS_META,
  BOOKING_FINANCE_ROLES,
  BOOKING_MANAGER_ROLES,
  DEAL_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
} from "@/config/sales";
import { requirePortalUser } from "@/features/auth";
import { env } from "@/env";
import {
  BookingProofDialog,
  CancelBookingDialog,
  PaymentRulesDialog,
  SPR_STATUS_META,
  SprPdfButton,
  SprRequestDialog,
  SprSignedDialog,
  SprTermsDialog,
  VerifyBookingButtons,
  type SprDocument,
} from "@/features/sales";
import {
  getPaymentRules,
  getSprDocument,
  getSprTerms,
  listDeals,
  sprStates,
} from "@/features/sales/server";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Booking" };

export default async function BookingPage() {
  const user = await requirePortalUser([
    "owner",
    "admin",
    "marketing_manager",
    "marketing",
    "finance",
  ]);
  const deals = await listDeals();
  const [sprs, terms, rules] = await Promise.all([
    sprStates(deals.map((deal) => deal.id)),
    getSprTerms(),
    getPaymentRules(),
  ]);
  const approved = deals.filter((deal) => sprs.get(deal.id)?.status === "disetujui");
  const documents = new Map(
    (
      await Promise.all(
        approved.map(async (deal) => [deal.id, await getSprDocument(deal.id)] as const),
      )
    ).filter((entry): entry is readonly [string, SprDocument] => entry[1] !== null),
  );
  const owner = user.roles.includes("owner");
  const manager = user.roles.some((role) =>
    (BOOKING_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const finance = user.roles.some((role) =>
    (BOOKING_FINANCE_ROLES as readonly string[]).includes(role),
  );
  const open = deals.filter((deal) => deal.status !== "batal");
  const count = (status: string) =>
    open.filter((deal) => deal.status === "booking" && deal.bookingFeeStatus === status).length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/crm"
        backLabel="Kembali ke CRM"
        title="Booking"
        description="Booking unit, bukti booking fee, SPR, dan verifikasi keuangan."
        actions={
          owner ? (
            <>
              <PaymentRulesDialog rules={rules} />
              <SprTermsDialog terms={terms} />
            </>
          ) : undefined
        }
      />
      <section aria-labelledby="ringkasan-booking" className="grid gap-3">
        <h2 id="ringkasan-booking" className="sr-only">
          Ringkasan booking
        </h2>
        <StatStrip>
          <StatCard
            icon={Agreement01Icon}
            tone="violet"
            label="Booking aktif"
            value={String(open.length)}
          />
          <StatCard
            icon={Clock01Icon}
            tone="orange"
            label="Menunggu bukti"
            value={String(count("menunggu_bukti") + count("ditolak"))}
          />
          <StatCard
            icon={Upload04Icon}
            tone="blue"
            label="Dicek keuangan"
            value={String(count("menunggu_verifikasi"))}
          />
          <StatCard
            icon={CheckmarkBadge01Icon}
            tone="green"
            label="Booking fee diterima"
            value={String(count("terverifikasi"))}
          />
        </StatStrip>
      </section>
      {deals.length === 0 ? (
        <EmptyState
          icon={Agreement01Icon}
          title="Belum ada booking"
          description="Booking dibuat dari halaman Stok unit untuk lead yang siap membayar booking fee."
          action={
            <Link
              href="/portal/crm/unit"
              className="text-sm font-semibold text-primary hover:underline"
            >
              Buka stok unit
            </Link>
          }
        />
      ) : (
        <ul aria-label="Daftar booking" className="grid gap-3 lg:grid-cols-2">
          {deals.map((deal) => {
            const fee = BOOKING_FEE_STATUS_META[deal.bookingFeeStatus];
            const mine = deal.marketingId === user.id;
            const awaitingProof =
              deal.status === "booking" &&
              (deal.bookingFeeStatus === "menunggu_bukti" || deal.bookingFeeStatus === "ditolak");
            return (
              <li
                key={deal.id}
                aria-label={`Booking ${deal.code}`}
                className={cn(
                  "grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5",
                  deal.status === "batal" && "opacity-70",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/portal/crm/booking/${deal.id}`}
                      className="inline-flex min-h-6 items-center text-sm font-semibold hover:underline"
                    >
                      {deal.code}, unit {deal.unitCode}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      <Link
                        href={`/portal/crm/${deal.leadId}`}
                        className="inline-flex min-h-6 items-center hover:underline"
                      >
                        {deal.leadName}
                      </Link>
                      , {formatPhoneDisplay(deal.leadPhone)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      deal.status === "batal" ? "bg-danger-100 text-danger-700" : fee.tone,
                    )}
                  >
                    {deal.status === "batal" ? DEAL_STATUS_LABEL.batal : fee.label}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">Harga</dt>
                    <dd className="font-semibold tabular-nums">{formatRupiah(deal.finalPrice)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Booking fee</dt>
                    <dd className="tabular-nums">{formatRupiah(deal.bookingFee)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Cara bayar</dt>
                    <dd>{PAYMENT_METHOD_LABEL[deal.paymentMethod]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Marketing</dt>
                    <dd>{deal.marketingName ?? "-"}</dd>
                  </div>
                </dl>
                {awaitingProof ? (
                  <p className="text-xs text-warning-800 dark:text-warning-200">
                    {deal.bookingRejectReason ? `Ditolak: ${deal.bookingRejectReason}. ` : ""}
                    Kirim bukti sebelum {formatDateTimeWIB(deal.bookingDueAt)} atau booking batal
                    otomatis.
                  </p>
                ) : null}
                {deal.hasProof ? (
                  <p className="text-xs text-muted-foreground">
                    Transfer {deal.bookingPaidOn ? formatDateWIB(deal.bookingPaidOn) : "-"}.{" "}
                    <a
                      href={`/portal/crm/booking/bukti?booking=${deal.id}`}
                      target="_blank"
                      rel="noopener"
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Lihat bukti
                    </a>
                  </p>
                ) : null}
                {deal.status !== "batal" && deal.bookingFeeStatus === "terverifikasi" ? (
                  <p className="text-xs">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        SPR_STATUS_META[sprs.get(deal.id)?.status ?? "draf"].tone,
                      )}
                    >
                      {SPR_STATUS_META[sprs.get(deal.id)?.status ?? "draf"].label}
                    </span>
                    {sprs.get(deal.id)?.number ? ` ${sprs.get(deal.id)?.number ?? ""}` : ""}
                    {sprs.get(deal.id)?.hasSigned ? (
                      <>
                        {", "}
                        <a
                          href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=spr`}
                          target="_blank"
                          rel="noopener"
                          className="font-medium text-primary underline-offset-2 hover:underline"
                        >
                          lihat SPR bermeterai
                        </a>
                      </>
                    ) : null}
                  </p>
                ) : null}
                {deal.cancelReason ? (
                  <p className="text-xs text-muted-foreground">Alasan batal: {deal.cancelReason}</p>
                ) : null}
                <div className="flex flex-wrap justify-end gap-2">
                  {awaitingProof && (mine || manager) ? (
                    <BookingProofDialog dealId={deal.id} code={deal.code} fee={deal.bookingFee} />
                  ) : null}
                  {deal.status === "booking" &&
                  deal.bookingFeeStatus === "terverifikasi" &&
                  (mine || manager) &&
                  (sprs.get(deal.id)?.status === "draf" ||
                    sprs.get(deal.id)?.status === "ditolak") ? (
                    <SprRequestDialog
                      dealId={deal.id}
                      code={deal.code}
                      leadName={deal.leadName}
                      resubmit={sprs.get(deal.id)?.status === "ditolak"}
                    />
                  ) : null}
                  {documents.get(deal.id) ? (
                    <>
                      <SprPdfButton
                        document={documents.get(deal.id) as SprDocument}
                        verifyBase={env.NEXT_PUBLIC_SITE_URL}
                      />
                      {mine || manager || finance ? (
                        <SprSignedDialog
                          dealId={deal.id}
                          sprNumber={documents.get(deal.id)?.sprNumber ?? deal.code}
                        />
                      ) : null}
                    </>
                  ) : null}
                  {finance &&
                  deal.status === "booking" &&
                  deal.bookingFeeStatus === "menunggu_verifikasi" ? (
                    <VerifyBookingButtons dealId={deal.id} code={deal.code} />
                  ) : null}
                  {manager &&
                  deal.status === "booking" &&
                  deal.bookingFeeStatus !== "terverifikasi" ? (
                    <CancelBookingDialog dealId={deal.id} code={deal.code} />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
