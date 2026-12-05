import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { TransferRequestDetail } from "../queries";

function TransferSummary({ item }: { item: TransferRequestDetail }) {
  return (
    <>
      <span className="font-semibold">
        Pindah unit {item.dealCode}, {item.oldUnitCode} ke {item.newUnitCode}
      </span>
      <span>
        {item.buyerName}, {item.projectName}
      </span>
      <span>Alasan: {item.reason}</span>
      <span>
        Harga baru {formatRupiah(item.newFinalPrice)}, uang terbawa{" "}
        {formatRupiah(item.creditAmount)}.
      </span>
    </>
  );
}

export function TransferCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: TransferRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Pindah unit ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <TransferSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="pindah_unit"
        fingerprint={fingerprint}
        face={face}
        summary={<TransferSummary item={item} />}
      />
    </li>
  );
}
