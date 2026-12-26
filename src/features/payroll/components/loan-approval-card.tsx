import { ExceptionDecision } from "@/features/attendance";
import { formatMonth, formatRupiah } from "@/lib/format";
import type { PayrollLoan } from "../types";

function LoanSummary({ item }: { item: PayrollLoan }) {
  return (
    <>
      <span className="font-semibold">{item.fullName}</span>
      <span className="tabular-nums">
        Kasbon {item.number}, {formatRupiah(item.amount)}
      </span>
      <span className="tabular-nums">
        Cicilan {formatRupiah(item.installment)} per bulan mulai gaji {formatMonth(item.startMonth)}
      </span>
    </>
  );
}

export function LoanApprovalCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: PayrollLoan;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Kasbon ${item.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <LoanSummary item={item} />
        <span className="text-muted-foreground">Keperluan: {item.purpose}</span>
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="kasbon"
        fingerprint={fingerprint}
        face={face}
        summary={<LoanSummary item={item} />}
      />
    </li>
  );
}
