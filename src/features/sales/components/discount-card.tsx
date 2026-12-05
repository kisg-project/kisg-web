import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { DiscountRequestDetail } from "../queries";

function DiscountSummary({ item }: { item: DiscountRequestDetail }) {
  const total = item.currentDiscount + item.amount;
  return (
    <>
      <span className="font-semibold">
        Diskon {item.dealCode}, unit {item.unitCode}
      </span>
      <span>
        {item.buyerName}, {item.projectName}
      </span>
      <span>
        Diskon {formatRupiah(item.amount)}, total {formatRupiah(total)} dari harga{" "}
        {formatRupiah(item.listPrice)} (
        {String(Math.round((total * 1000) / item.listPrice) / 10).replace(".", ",")}%).
      </span>
      {item.reason ? <span>Alasan: {item.reason}</span> : null}
    </>
  );
}

export function DiscountCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: DiscountRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Diskon ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <DiscountSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="diskon"
        fingerprint={fingerprint}
        face={face}
        summary={<DiscountSummary item={item} />}
      />
    </li>
  );
}
