import type { Metadata } from "next";
import Link from "next/link";
import {
  Agreement01Icon,
  CheckmarkBadge01Icon,
  Clock01Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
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
  CancellationRulesDialog,
  NameTransferFeeDialog,
  PaymentRulesDialog,
  PPJB_STATUS_META,
  PpjbPdfButton,
  PpjbRequestButton,
  PpjbSettingsDialog,
  PpjbSignedDialog,
  SPR_STATUS_META,
  SprPdfButton,
  SprRequestDialog,
  SprSignedDialog,
  SprTermsDialog,
  VerifyBookingButtons,
  type PpjbDocument,
  type SprDocument,
} from "@/features/sales";
import {
  getCancellationRules,
  getNameTransferFee,
  getPaymentRules,
  getPpjbDocument,
  getPpjbSettings,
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
  const [sprs, terms, rules, ppjbSettings, cancellationRules, nameTransferFee] = await Promise.all([
    sprStates(deals.map((deal) => deal.id)),
    getSprTerms(),
    getPaymentRules(),
    getPpjbSettings(),
    getCancellationRules(),
    getNameTransferFee(),
  ]);
  const ppjbReady = deals.filter((deal) => {
    const status = sprs.get(deal.id)?.ppjb.status;
    return status === "disetujui" || status === "ditandatangani";
  });
  const ppjbDocuments = new Map(
    (
      await Promise.all(
        ppjbReady.map(async (deal) => [deal.id, await getPpjbDocument(deal.id)] as const),
      )
    ).filter((entry): entry is readonly [string, PpjbDocument] => entry[1] !== null),
  );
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
        title="Booking"
        description="Booking unit, bukti booking fee, SPR, dan verifikasi keuangan."
        actions={
          owner ? (
            <>
              <PaymentRulesDialog rules={rules} />
              <SprTermsDialog terms={terms} />
              <PpjbSettingsDialog settings={ppjbSettings} />
              <CancellationRulesDialog rules={cancellationRules} />
              <NameTransferFeeDialog fee={nameTransferFee} />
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
        <ul
          aria-label="Daftar booking"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {deals.map((deal) => {
            const fee = BOOKING_FEE_STATUS_META[deal.bookingFeeStatus];
            const buyerName = deal.buyer?.fullName ?? deal.leadName;
            const spr = sprs.get(deal.id);
            const sprMeta = SPR_STATUS_META[spr?.status ?? "draf"];
            const mine = deal.marketingId === user.id;
            const awaitingProof =
              deal.status === "booking" &&
              (deal.bookingFeeStatus === "menunggu_bukti" || deal.bookingFeeStatus === "ditolak");
            const ppjbStatus = spr?.ppjb.status ?? "draf";
            const ppjbMeta = PPJB_STATUS_META[ppjbStatus];
            const ppjbDoc = ppjbDocuments.get(deal.id);
            const status =
              deal.status === "batal"
                ? { label: DEAL_STATUS_LABEL.batal, tone: "bg-danger-100 text-danger-700" }
                : deal.status === "akad" || deal.status === "serah_terima"
                  ? {
                      label: DEAL_STATUS_LABEL[deal.status],
                      tone: "bg-success-100 text-success-800",
                    }
                  : ppjbStatus !== "draf"
                    ? ppjbMeta
                    : deal.bookingFeeStatus === "terverifikasi"
                      ? sprMeta
                      : fee;
            const sprDoc = documents.get(deal.id);
            const actions = [
              awaitingProof && (mine || manager) ? (
                <BookingProofDialog
                  key="bukti"
                  dealId={deal.id}
                  code={deal.code}
                  fee={deal.bookingFee}
                />
              ) : null,
              deal.status === "booking" &&
              deal.bookingFeeStatus === "terverifikasi" &&
              (mine || manager) &&
              (spr?.status === "draf" || spr?.status === "ditolak") ? (
                <SprRequestDialog
                  key="spr"
                  dealId={deal.id}
                  code={deal.code}
                  leadName={deal.leadName}
                  buyer={deal.buyer}
                  resubmit={spr.status === "ditolak"}
                />
              ) : null,
              sprDoc ? (
                <SprPdfButton key="pdf" document={sprDoc} verifyBase={env.NEXT_PUBLIC_SITE_URL} />
              ) : null,
              sprDoc && (mine || manager || finance) ? (
                <SprSignedDialog key="ttd" dealId={deal.id} sprNumber={sprDoc.sprNumber} />
              ) : null,
              deal.status !== "batal" &&
              spr?.status === "ditandatangani" &&
              (ppjbStatus === "draf" || ppjbStatus === "ditolak") &&
              (mine || manager) ? (
                <PpjbRequestButton
                  key="ppjb"
                  dealId={deal.id}
                  code={deal.code}
                  resubmit={ppjbStatus === "ditolak"}
                />
              ) : null,
              ppjbDoc ? (
                <PpjbPdfButton
                  key="ppjb-pdf"
                  document={ppjbDoc}
                  verifyBase={env.NEXT_PUBLIC_SITE_URL}
                />
              ) : null,
              ppjbDoc && ppjbStatus === "disetujui" && (mine || manager || finance) ? (
                <PpjbSignedDialog key="ppjb-ttd" dealId={deal.id} ppjbNumber={ppjbDoc.ppjbNumber} />
              ) : null,
              finance &&
              deal.status === "booking" &&
              deal.bookingFeeStatus === "menunggu_verifikasi" ? (
                <VerifyBookingButtons key="verifikasi" dealId={deal.id} code={deal.code} />
              ) : null,
              manager && deal.status === "booking" && deal.bookingFeeStatus !== "terverifikasi" ? (
                <CancelBookingDialog key="batal" dealId={deal.id} code={deal.code} />
              ) : null,
            ].filter(Boolean);
            const link =
              "inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline";
            return (
              <DetailCard
                key={deal.id}
                itemLabel={`Booking ${deal.code}`}
                title={`${deal.code}, unit ${deal.unitCode}`}
                meta={`${buyerName}, ${formatRupiah(deal.finalPrice)}`}
                leading={
                  <span className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                    <Icon icon={Agreement01Icon} className="size-4" />
                  </span>
                }
                status={
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      status.tone,
                    )}
                  >
                    {status.label}
                  </span>
                }
                dialogTitle={`Booking ${deal.code}`}
                dialogDescription={`Unit ${deal.unitCode}, ${buyerName}`}
                dialogIcon={Agreement01Icon}
              >
                <DetailRows
                  rows={[
                    [
                      "Pembeli",
                      <Link key="lead" href={`/portal/crm/${deal.leadId}`} className={link}>
                        {buyerName}
                      </Link>,
                    ],
                    ["Nomor HP", formatPhoneDisplay(deal.buyer?.phone ?? deal.leadPhone)],
                    ["Harga", formatRupiah(deal.finalPrice)],
                    ["Booking fee", `${formatRupiah(deal.bookingFee)}, ${fee.label.toLowerCase()}`],
                    ["Cara bayar", PAYMENT_METHOD_LABEL[deal.paymentMethod]],
                    ["Marketing", deal.marketingName ?? "-"],
                    ["SPR", `${sprMeta.label}${spr?.number ? `, ${spr.number}` : ""}`],
                    ["PPJB", `${ppjbMeta.label}${spr?.ppjb.number ? `, ${spr.ppjb.number}` : ""}`],
                  ]}
                />
                {awaitingProof ? (
                  <p className="rounded-lg bg-warning-50 p-3 text-xs text-warning-800 dark:bg-warning-950 dark:text-warning-200">
                    {deal.bookingRejectReason ? `Ditolak: ${deal.bookingRejectReason}. ` : ""}
                    Kirim bukti sebelum {formatDateTimeWIB(deal.bookingDueAt)} atau booking batal
                    otomatis.
                  </p>
                ) : null}
                {deal.cancelReason ? (
                  <p className="text-xs text-muted-foreground">Alasan batal: {deal.cancelReason}</p>
                ) : null}
                <ul aria-label="Dokumen booking" className="grid gap-1.5 text-xs">
                  {deal.hasProof ? (
                    <li>
                      Transfer {deal.bookingPaidOn ? formatDateWIB(deal.bookingPaidOn) : "-"}.{" "}
                      <a
                        href={`/portal/crm/booking/bukti?booking=${deal.id}`}
                        target="_blank"
                        rel="noopener"
                        className={link}
                      >
                        Lihat bukti
                      </a>
                    </li>
                  ) : null}
                  {spr?.hasSigned ? (
                    <li>
                      <a
                        href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=spr`}
                        target="_blank"
                        rel="noopener"
                        className={link}
                      >
                        Lihat SPR bermeterai
                      </a>
                    </li>
                  ) : null}
                  {spr?.ppjb.hasSigned ? (
                    <li>
                      <a
                        href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=ppjb`}
                        target="_blank"
                        rel="noopener"
                        className={link}
                      >
                        Lihat PPJB bermeterai
                      </a>
                    </li>
                  ) : null}
                  <li>
                    <Link href={`/portal/crm/booking/${deal.id}`} className={link}>
                      Buka detail booking
                    </Link>
                  </li>
                </ul>
                {actions.length > 0 ? (
                  <DetailSection title="Aksi">
                    <div className="flex flex-wrap gap-2">{actions}</div>
                  </DetailSection>
                ) : null}
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}
