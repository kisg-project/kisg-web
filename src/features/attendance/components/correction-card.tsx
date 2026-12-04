import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import type { CorrectionRequest } from "../queries/attendance";
import { ExceptionDecision } from "./exception-decision";

export function CorrectionSummary({ item }: { item: CorrectionRequest }) {
  return (
    <>
      <span className="font-semibold">{item.userName}</span>
      <span>Koreksi jam pulang {formatDateWIB(item.workDate)}</span>
      <span>
        Masuk {formatTimeWIB(item.clockInAt)}, pulang {formatTimeWIB(item.clockOutAt)}
      </span>
      <span>Alasan: {item.reason}</span>
    </>
  );
}

export function CorrectionCard({
  item,
  fingerprint,
  face = false,
  context,
}: {
  item: CorrectionRequest;
  fingerprint: boolean;
  face?: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Koreksi jam pulang ${item.userName}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <CorrectionSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="koreksi_absen"
        fingerprint={fingerprint}
        face={face}
        summary={<CorrectionSummary item={item} />}
      />
    </li>
  );
}
