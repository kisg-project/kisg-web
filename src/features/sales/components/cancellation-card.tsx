import { DEAL_STATUS_LABEL } from "@/config/sales";
import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { CancellationRequestDetail } from "../queries";

function CancellationSummary({ item }: { item: CancellationRequestDetail }) {
  return (
    <>
      <span className="font-semibold">
        Pembatalan {item.dealCode}, unit {item.unitCode}
      </span>
      <span>
        {item.buyerName}, tahap {DEAL_STATUS_LABEL[item.stage]}
      </span>
      <span>Alasan: {item.reason}</span>
      <span>
        Dibayar {formatRupiah(item.paidTotal)}, hangus {formatRupiah(item.forfeit)}, penalti{" "}
        {formatRupiah(item.penalty)}, refund {formatRupiah(item.refundAmount)}.
      </span>
    </>
  );
}

export function CancellationCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: CancellationRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Pembatalan ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <CancellationSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="pembatalan"
        fingerprint={fingerprint}
        face={face}
        summary={<CancellationSummary item={item} />}
      />
    </li>
  );
}
