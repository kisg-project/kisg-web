import { PAYMENT_METHOD_LABEL } from "@/config/sales";
import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { SprRequestDetail } from "../queries";

function SprSummary({ item }: { item: SprRequestDetail }) {
  return (
    <>
      <span className="font-semibold">
        SPR {item.dealCode}, unit {item.unitCode}
      </span>
      <span>
        {item.buyerName ?? "Pembeli"}
        {item.buyerNik ? `, NIK ****${item.buyerNik.slice(-4)}` : ""}
      </span>
      <span>
        {item.projectName}, {formatRupiah(item.finalPrice)},{" "}
        {PAYMENT_METHOD_LABEL[item.paymentMethod]}
      </span>
      <span>
        Booking fee {formatRupiah(item.bookingFee)} diterima. Diajukan{" "}
        {item.requestedByName ?? "marketing"}.
      </span>
    </>
  );
}

export function SprCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: SprRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`SPR ${item.dealCode}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <SprSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="spr"
        fingerprint={fingerprint}
        face={face}
        summary={<SprSummary item={item} />}
      />
    </li>
  );
}
