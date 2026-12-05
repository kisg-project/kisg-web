import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Alert02Icon,
  Coins01Icon,
  Invoice01Icon,
  MoneyReceive01Icon,
} from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  BOOKING_FINANCE_ROLES,
  BOOKING_MANAGER_ROLES,
  CUSTOMER_PAYMENT_STATUS_META,
  DEAL_STATUS_LABEL,
  INSTALLMENT_STATUS_META,
  PAYMENT_METHOD_LABEL,
  REQUIRED_CUSTOMER_DOCUMENTS,
} from "@/config/sales";
import { requirePortalUser } from "@/features/auth";
import {
  AkadDialog,
  BastPdfButton,
  BastSignedDialog,
  BuyerTransferDialog,
  CancellationRequestDialog,
  CustomerDocuments,
  HandoverDialog,
  CustomerPaymentDialog,
  DiscountRequestDialog,
  KprCreateDialog,
  KprList,
  RefundDialog,
  UnitTransferDialog,
  SPR_STATUS_META,
  ScheduleDialog,
  VerifyPaymentButtons,
} from "@/features/sales";
import {
  getBastDocument,
  getNameTransferFee,
  listBuyerTransfers,
  getDealClosing,
  getDealDetail,
  listAvailableUnits,
  listCancellations,
  listCustomerDocuments,
  listDiscounts,
  listKprApplications,
  listKprBanks,
  listPromosForDeal,
  listTransfers,
} from "@/features/sales/server";
import { todayWib } from "@/features/attendance";
import { formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail booking" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DealPage({ params }: PageProps<"/portal/crm/booking/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser([
    "owner",
    "admin",
    "marketing_manager",
    "marketing",
    "kpr_officer",
    "finance",
  ]);
  const detail = await getDealDetail(id);
  if (!detail) notFound();
  const { deal, spr, schedule, payments, rules } = detail;
  const kpr = deal.paymentMethod === "kpr";
  const closingStage = ["ppjb", "akad", "serah_terima"].includes(deal.status);
  const transferable =
    ["booking", "spr", "ppjb"].includes(deal.status) && deal.bookingFeeStatus === "terverifikasi";
  const discountable =
    deal.status === "booking" &&
    (spr === null || spr.status === "draf" || spr.status === "ditolak") &&
    schedule.length === 0;
  const [
    documents,
    applications,
    banks,
    closing,
    bast,
    cancellations,
    transfers,
    units,
    discounts,
    promos,
    buyerTransfers,
    nameTransferFee,
  ] = await Promise.all([
    listCustomerDocuments(deal.leadId),
    kpr ? listKprApplications(deal.id) : Promise.resolve([]),
    kpr ? listKprBanks() : Promise.resolve([]),
    closingStage ? getDealClosing(deal.id) : Promise.resolve(null),
    deal.status === "serah_terima" ? getBastDocument(deal.id) : Promise.resolve(null),
    listCancellations(deal.id),
    listTransfers(deal.id),
    transferable ? listAvailableUnits() : Promise.resolve([]),
    listDiscounts(deal.id),
    discountable ? listPromosForDeal(deal.id) : Promise.resolve([]),
    listBuyerTransfers(deal.id),
    getNameTransferFee(),
  ]);
  const pendingBuyerTransfer = buyerTransfers.some((item) => item.status === "menunggu");
  const buyerTransferable =
    ["spr", "ppjb"].includes(deal.status) &&
    (spr?.status === "disetujui" || spr?.status === "ditandatangani");
  const pendingDiscount = discounts.some((item) => item.status === "menunggu");
  const pendingTransfer = transfers.some((item) => item.status === "menunggu");
  const pendingCancellation = cancellations.some((item) => item.status === "menunggu");
  const manager = user.roles.some((role) =>
    (BOOKING_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const finance = user.roles.some((role) =>
    (BOOKING_FINANCE_ROLES as readonly string[]).includes(role),
  );
  const mine = deal.marketingId === user.id;
  const kprOfficer = user.roles.includes("kpr_officer");
  const canManageKpr = manager || kprOfficer;
  const akadDone = applications.some((item) =>
    ["akad_kredit", "pencairan", "selesai"].includes(item.stage),
  );
  const today = todayWib();
  const total = schedule.reduce((sum, item) => sum + item.amount, 0);
  const paid = schedule.reduce((sum, item) => sum + item.paidAmount, 0);
  const overdue = schedule
    .filter((item) => item.status !== "lunas" && item.dueDate !== null && item.dueDate < today)
    .reduce((sum, item) => sum + item.amount - item.paidAmount, 0);
  const pendingBy = (scheduleId: string) =>
    payments
      .filter(
        (payment) => payment.scheduleId === scheduleId && payment.status === "menunggu_verifikasi",
      )
      .reduce((sum, payment) => sum + payment.amount, 0);
  const labelOf = new Map(schedule.map((item) => [item.id, item.label]));
  const canSchedule =
    (mine || manager) &&
    deal.status !== "batal" &&
    (spr?.status === "disetujui" || spr?.status === "ditandatangani") &&
    !payments.some((payment) => payment.status !== "ditolak");
  const canPay = mine || manager || finance;

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title={`${deal.code}, unit ${deal.unitCode}`}
        description={`${detail.buyerName ?? deal.leadName}, ${formatPhoneDisplay(detail.buyerPhone ?? deal.leadPhone)}.${DEAL_STATUS_LABEL[deal.status]}, ${PAYMENT_METHOD_LABEL[deal.paymentMethod]}.`}
        actions={
          canSchedule ? (
            <ScheduleDialog
              dealId={deal.id}
              method={deal.paymentMethod}
              price={deal.finalPrice}
              bookingFee={deal.bookingFee}
              rules={rules}
              regenerate={schedule.some((item) => item.kind !== "booking_fee")}
            />
          ) : undefined
        }
      />
      <section aria-labelledby="ringkasan-tagihan" className="grid gap-3">
        <h2 id="ringkasan-tagihan" className="sr-only">
          Ringkasan tagihan
        </h2>
        <StatStrip>
          <StatCard
            icon={Invoice01Icon}
            tone="violet"
            label="Harga jual"
            value={formatRupiah(deal.finalPrice)}
          />
          <StatCard
            icon={MoneyReceive01Icon}
            tone="green"
            label="Sudah dibayar"
            value={formatRupiah(paid)}
          />
          <StatCard
            icon={Coins01Icon}
            tone="blue"
            label="Sisa tagihan"
            value={formatRupiah(Math.max(total - paid, 0))}
          />
          <StatCard
            icon={Alert02Icon}
            tone="red"
            label="Lewat jatuh tempo"
            value={formatRupiah(overdue)}
          />
        </StatStrip>
      </section>
      <p className="text-xs">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
            SPR_STATUS_META[spr?.status ?? "draf"].tone,
          )}
        >
          {SPR_STATUS_META[spr?.status ?? "draf"].label}
        </span>
        {spr?.number ? ` ${spr.number}` : ""}. Pembeli {detail.buyerName ?? deal.leadName}.{" "}
        <Link
          href={`/portal/crm/${deal.leadId}`}
          className="font-medium text-primary hover:underline"
        >
          Buka lead
        </Link>
      </p>

      <section aria-labelledby="jadwal-bayar" className="grid gap-3">
        <h2 id="jadwal-bayar" className="text-sm font-semibold">
          Jadwal bayar
        </h2>
        {schedule.length === 0 ? (
          <EmptyState
            icon={Invoice01Icon}
            title="Jadwal bayar belum dibuat"
            description="Jadwal dibuat setelah SPR disetujui, sesuai cara bayar konsumen."
          />
        ) : (
          <ul aria-label="Daftar tagihan" className="grid gap-2">
            {schedule.map((item) => {
              const meta = INSTALLMENT_STATUS_META[item.status];
              const remaining = item.amount - item.paidAmount - pendingBy(item.id);
              const late = item.status !== "lunas" && item.dueDate !== null && item.dueDate < today;
              return (
                <li
                  key={item.id}
                  aria-label={`Tagihan ${item.label}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--line-strong) bg-card p-3"
                >
                  <div className="min-w-0 text-xs">
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p
                      className={cn(
                        "text-muted-foreground",
                        late && "font-semibold text-danger-700",
                      )}
                    >
                      {item.dueDate
                        ? `Jatuh tempo ${formatDateWIB(item.dueDate)}`
                        : "Dibayar bank saat akad kredit"}
                      {late ? ", lewat jatuh tempo" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatRupiah(item.amount)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        meta.tone,
                      )}
                    >
                      {meta.label}
                    </span>
                    {canPay && remaining > 0 && item.status !== "lunas" ? (
                      <CustomerPaymentDialog
                        dealId={deal.id}
                        scheduleId={item.id}
                        label={item.label}
                        remaining={remaining}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {payments.length > 0 ? (
        <section aria-labelledby="riwayat-bayar" className="grid gap-3">
          <h2 id="riwayat-bayar" className="text-sm font-semibold">
            Riwayat pembayaran
          </h2>
          <ul aria-label="Riwayat pembayaran" className="grid gap-2">
            {payments.map((payment) => {
              const meta = CUSTOMER_PAYMENT_STATUS_META[payment.status];
              const label = `${labelOf.get(payment.scheduleId) ?? "tagihan"} ${formatRupiah(payment.amount)}`;
              return (
                <li
                  key={payment.id}
                  aria-label={`Pembayaran ${label}`}
                  className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{label}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        meta.tone,
                      )}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    {payment.hasProof ? "Transfer" : "Pencairan bank"}{" "}
                    {formatDateWIB(payment.paidOn)}.{" "}
                    {payment.hasProof ? (
                      <a
                        href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=bayar&pembayaran=${payment.id}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Lihat bukti
                      </a>
                    ) : null}
                    {payment.rejectReason ? ` Ditolak: ${payment.rejectReason}` : ""}
                  </p>
                  {finance && payment.status === "menunggu_verifikasi" ? (
                    <VerifyPaymentButtons paymentId={payment.id} label={label} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      {kpr ? (
        <section aria-labelledby="proses-kpr" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="proses-kpr" className="text-sm font-semibold">
              Proses KPR
            </h2>
            {(mine || canManageKpr) &&
            deal.status !== "batal" &&
            deal.bookingFeeStatus === "terverifikasi" &&
            !akadDone ? (
              <KprCreateDialog
                dealId={deal.id}
                code={deal.code}
                price={deal.finalPrice}
                banks={banks}
              />
            ) : null}
          </div>
          <KprList applications={applications} canManage={canManageKpr} finance={finance} />
        </section>
      ) : null}

      {closing ? (
        <section
          aria-labelledby="akad-serah-terima"
          className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="akad-serah-terima" className="text-sm font-semibold">
              Akad dan serah terima
            </h2>
            <div className="flex flex-wrap gap-2">
              {deal.status === "ppjb" && closing.ppjbSigned && (manager || finance) ? (
                <AkadDialog dealId={deal.id} code={deal.code} />
              ) : null}
              {deal.status === "akad" && manager ? (
                <HandoverDialog dealId={deal.id} code={deal.code} />
              ) : null}
              {bast ? <BastPdfButton document={bast} /> : null}
              {deal.status === "serah_terima" && closing.bastNumber && (manager || finance) ? (
                <BastSignedDialog dealId={deal.id} bastNumber={closing.bastNumber} />
              ) : null}
            </div>
          </div>
          {closing.akadDate ? (
            <dl className="grid gap-2 text-xs sm:grid-cols-2">
              {(
                [
                  ["Tanggal akad", formatDateWIB(closing.akadDate)],
                  ["Akta AJB", closing.ajbNumber ?? "-"],
                  ["Tanggal AJB", closing.ajbDate ? formatDateWIB(closing.ajbDate) : "-"],
                  ["Notaris atau PPAT", closing.ppatName ?? "-"],
                  ...(closing.bastNumber
                    ? ([
                        ["Nomor BAST", closing.bastNumber],
                        [
                          "Serah terima",
                          closing.handoverDate ? formatDateWIB(closing.handoverDate) : "-",
                        ],
                        ["Jumlah kunci", closing.bastKeys ? String(closing.bastKeys) : "-"],
                      ] as const)
                    : []),
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-muted-foreground">
              {closing.ppjbSigned
                ? "PPJB sudah bermeterai. Catat akad setelah tagihan lunas."
                : "Akad dicatat setelah PPJB bertanda tangan dan bermeterai."}
            </p>
          )}
          {closing.hasAjbScan || closing.hasBastSigned ? (
            <ul aria-label="Dokumen akad" className="flex flex-wrap gap-3 text-xs">
              {closing.hasAjbScan ? (
                <li>
                  <a
                    href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=ajb`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Lihat scan AJB
                  </a>
                </li>
              ) : null}
              {closing.hasBastSigned ? (
                <li>
                  <a
                    href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=bast`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Lihat BAST bertanda tangan
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
        </section>
      ) : null}
      {cancellations.length > 0 ||
      (["booking", "spr", "ppjb"].includes(deal.status) &&
        deal.bookingFeeStatus === "terverifikasi" &&
        (mine || manager)) ? (
        <section
          aria-labelledby="pembatalan"
          className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="pembatalan" className="text-sm font-semibold">
              Pembatalan
            </h2>
            {["booking", "spr", "ppjb"].includes(deal.status) &&
            deal.bookingFeeStatus === "terverifikasi" &&
            !pendingCancellation &&
            !pendingTransfer &&
            !pendingBuyerTransfer &&
            (mine || manager) ? (
              <CancellationRequestDialog dealId={deal.id} code={deal.code} />
            ) : null}
          </div>
          {cancellations.length === 0 ? null : (
            <ul aria-label="Pengajuan pembatalan" className="grid gap-2">
              {cancellations.map((item) => (
                <li
                  key={item.id}
                  aria-label={`Pembatalan ${formatDateWIB(item.createdAt)}`}
                  className="grid gap-2 rounded-lg border border-(--line-strong) p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">Diajukan {formatDateWIB(item.createdAt)}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        item.status === "menunggu"
                          ? "bg-warning-100 text-warning-800"
                          : item.status === "disetujui"
                            ? "bg-danger-100 text-danger-700"
                            : "bg-neutral-100 text-neutral-700",
                      )}
                    >
                      {item.status === "menunggu"
                        ? "Menunggu persetujuan"
                        : item.status === "disetujui"
                          ? "Disetujui"
                          : "Ditolak"}
                    </span>
                  </div>
                  <p>{item.reason}</p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
                    {(
                      [
                        ["Dibayar", item.paidTotal],
                        ["Booking fee hangus", item.forfeit],
                        ["Penalti", item.penalty],
                        ["Refund", item.refundAmount],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">{formatRupiah(value)}</dd>
                      </div>
                    ))}
                  </dl>
                  {item.decisionNote ? (
                    <p className="text-muted-foreground">Catatan: {item.decisionNote}</p>
                  ) : null}
                  {item.status === "disetujui" && item.refundAmount > 0 ? (
                    item.refundPaidOn ? (
                      <p className="text-muted-foreground">
                        Refund ditransfer {formatDateWIB(item.refundPaidOn)}.{" "}
                        {item.hasRefundProof ? (
                          <a
                            href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=refund&pembatalan=${item.id}`}
                            target="_blank"
                            rel="noopener"
                            className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                          >
                            Lihat bukti refund
                          </a>
                        ) : null}
                      </p>
                    ) : finance ? (
                      <div className="flex justify-end">
                        <RefundDialog
                          dealId={deal.id}
                          requestId={item.id}
                          amount={item.refundAmount}
                        />
                      </div>
                    ) : (
                      <p className="text-muted-foreground">Refund menunggu transfer keuangan.</p>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {transfers.length > 0 || (transferable && (mine || manager)) ? (
        <section
          aria-labelledby="pindah-unit"
          className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="pindah-unit" className="text-sm font-semibold">
              Pindah unit
            </h2>
            {transferable &&
            !pendingTransfer &&
            !pendingCancellation &&
            !pendingBuyerTransfer &&
            (mine || manager) ? (
              <UnitTransferDialog dealId={deal.id} code={deal.code} units={units} />
            ) : null}
          </div>
          {transfers.length === 0 ? null : (
            <ul aria-label="Pengajuan pindah unit" className="grid gap-2">
              {transfers.map((item) => (
                <li
                  key={item.id}
                  aria-label={`Pindah ke ${item.newUnitCode}`}
                  className="grid gap-2 rounded-lg border border-(--line-strong) p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {item.oldUnitCode} ke {item.newUnitCode}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        item.status === "menunggu"
                          ? "bg-warning-100 text-warning-800"
                          : item.status === "disetujui"
                            ? "bg-success-100 text-success-800"
                            : "bg-neutral-100 text-neutral-700",
                      )}
                    >
                      {item.status === "menunggu"
                        ? "Menunggu persetujuan"
                        : item.status === "disetujui"
                          ? "Disetujui"
                          : "Ditolak"}
                    </span>
                  </div>
                  <p>{item.reason}</p>
                  <p className="text-muted-foreground tabular-nums">
                    Harga baru {formatRupiah(item.newFinalPrice)}, uang terbawa{" "}
                    {formatRupiah(item.creditAmount)}.
                    {item.decisionNote ? ` Catatan: ${item.decisionNote}` : ""}
                  </p>
                  {item.newDealId ? (
                    <Link
                      href={`/portal/crm/booking/${item.newDealId}`}
                      className="inline-flex min-h-6 w-fit items-center font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Buka booking baru
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {buyerTransfers.length > 0 || (buyerTransferable && (mine || manager)) ? (
        <section
          aria-labelledby="alih-nama"
          className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="alih-nama" className="text-sm font-semibold">
              Alih nama pembeli
            </h2>
            {buyerTransferable &&
            nameTransferFee !== null &&
            !pendingBuyerTransfer &&
            !pendingTransfer &&
            !pendingCancellation &&
            (mine || manager) ? (
              <BuyerTransferDialog dealId={deal.id} code={deal.code} fee={nameTransferFee} />
            ) : null}
          </div>
          {buyerTransferable && nameTransferFee === null && buyerTransfers.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Owner belum mengatur biaya alih nama di halaman Booking.
            </p>
          ) : null}
          {buyerTransfers.length === 0 ? null : (
            <ul aria-label="Pengajuan alih nama" className="grid gap-2">
              {buyerTransfers.map((item) => (
                <li
                  key={item.id}
                  aria-label={`Alih nama ke ${item.fullName}`}
                  className="grid gap-1 rounded-lg border border-(--line-strong) p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {item.oldBuyerName} ke {item.fullName}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        item.status === "menunggu"
                          ? "bg-warning-100 text-warning-800"
                          : item.status === "disetujui"
                            ? "bg-success-100 text-success-800"
                            : "bg-neutral-100 text-neutral-700",
                      )}
                    >
                      {item.status === "menunggu"
                        ? "Menunggu persetujuan"
                        : item.status === "disetujui"
                          ? "Disetujui"
                          : "Ditolak"}
                    </span>
                  </div>
                  <p>{item.reason}</p>
                  <p className="text-muted-foreground tabular-nums">
                    Diajukan {formatDateWIB(item.createdAt)}, biaya {formatRupiah(item.feeAmount)}.
                    {item.decisionNote ? ` Catatan: ${item.decisionNote}` : ""}
                  </p>
                  {item.hasFeeProof || item.hasOldSpr || item.hasOldPpjb ? (
                    <div className="flex flex-wrap gap-x-3">
                      {(
                        [
                          ["alih_nama", "Lihat bukti biaya", item.hasFeeProof],
                          ["spr_lama", `SPR lama ${item.oldSprNumber ?? ""}`, item.hasOldSpr],
                          ["ppjb_lama", `PPJB lama ${item.oldPpjbNumber ?? ""}`, item.hasOldPpjb],
                        ] as const
                      )
                        .filter(([, , show]) => show)
                        .map(([kind, label]) => (
                          <a
                            key={kind}
                            href={`/portal/crm/booking/bukti?booking=${deal.id}&jenis=${kind}&pengalihan=${item.id}`}
                            target="_blank"
                            rel="noopener"
                            className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                          >
                            {label.trim()}
                          </a>
                        ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {discounts.length > 0 || (discountable && (mine || manager)) ? (
        <section
          aria-labelledby="diskon-promo"
          className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="diskon-promo" className="text-sm font-semibold">
              Diskon dan promo
            </h2>
            {discountable && !pendingDiscount && (mine || manager) ? (
              <DiscountRequestDialog dealId={deal.id} code={deal.code} promos={promos} />
            ) : null}
          </div>
          {discounts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Diskon hanya bisa diajukan sebelum SPR disetujui dan jadwal bayar dibuat.
            </p>
          ) : (
            <ul aria-label="Pengajuan diskon" className="grid gap-2">
              {discounts.map((item) => (
                <li
                  key={item.id}
                  aria-label={`Diskon ${formatRupiah(item.amount)}`}
                  className="grid gap-1 rounded-lg border border-(--line-strong) p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold tabular-nums">
                      {item.promoName ?? "Diskon khusus"}, {formatRupiah(item.amount)}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        item.status === "menunggu"
                          ? "bg-warning-100 text-warning-800"
                          : item.status === "disetujui"
                            ? "bg-success-100 text-success-800"
                            : "bg-neutral-100 text-neutral-700",
                      )}
                    >
                      {item.status === "menunggu"
                        ? "Menunggu persetujuan"
                        : item.status === "ditolak"
                          ? "Ditolak"
                          : item.autoApproved
                            ? "Berlaku"
                            : "Disetujui"}
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    Diajukan {formatDateWIB(item.createdAt)}.{item.reason ? ` ${item.reason}` : ""}
                    {item.decisionNote ? ` Catatan: ${item.decisionNote}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <CustomerDocuments
        leadId={deal.leadId}
        documents={documents}
        required={REQUIRED_CUSTOMER_DOCUMENTS[deal.paymentMethod]}
        userId={user.id}
        canUpload={(mine || manager) && deal.status !== "batal"}
        canReview={manager || finance}
        canManage={manager}
      />
    </div>
  );
}
