import { ExceptionDecision } from "@/features/attendance";
import { formatPhoneDisplay, formatRupiah } from "@/lib/format";
import type { BuyerTransferDetail } from "../queries";

function BuyerTransferSummary({ item }: { item: BuyerTransferDetail }) {
  return (
    <>
      <span className="font-semibold">
        Alih nama {item.dealCode}, unit {item.unitCode}
      </span>
      <span>
        {item.oldBuyerName} ke {item.buyerName}, {item.projectName}
      </span>
      <span>
        NIK {item.buyerNik}, {formatPhoneDisplay(item.buyerPhone)}
      </span>
      <span>Alasan: {item.reason}</span>
      <span>
        {item.feeAmount > 0
          ? `Biaya alih nama ${formatRupiah(item.feeAmount)}, bukti terlampir.`
          : "Tanpa biaya alih nama."}
      </span>
    </>
  );
}

export function BuyerTransferCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: BuyerTransferDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Alih nama ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <BuyerTransferSummary item={item} />
        {item.hasFeeProof ? (
          <a
            href={`/portal/crm/booking/bukti?booking=${item.dealId}&jenis=alih_nama&pengalihan=${item.id}`}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-6 w-fit items-center text-xs font-medium text-primary underline-offset-2 hover:underline"
          >
            Lihat bukti biaya
          </a>
        ) : null}
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="alih_nama"
        fingerprint={fingerprint}
        face={face}
        summary={<BuyerTransferSummary item={item} />}
      />
    </li>
  );
}
