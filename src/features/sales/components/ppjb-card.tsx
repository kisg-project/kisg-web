import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { PpjbRequestDetail } from "../queries";

function PpjbSummary({ item }: { item: PpjbRequestDetail }) {
  return (
    <>
      <span className="font-semibold">
        PPJB {item.dealCode}, unit {item.unitCode}
      </span>
      <span>
        {item.buyerName ?? "Pembeli"}
        {item.sprNumber ? `, ${item.sprNumber}` : ""}
      </span>
      <span>
        {item.projectName}, {formatRupiah(item.finalPrice)},{" "}
        {PAYMENT_METHOD_LABEL[item.paymentMethod]}
      </span>
      <span>Diajukan {item.requestedByName ?? "marketing"}.</span>
    </>
  );
}

export function PpjbCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: PpjbRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`PPJB ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <PpjbSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="ppjb"
        fingerprint={fingerprint}
        face={face}
        summary={<PpjbSummary item={item} />}
      />
    </li>
  );
}
