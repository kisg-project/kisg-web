import { OVERTIME_DAY_KIND_LABEL } from "@/config/overtime";
import { ExceptionDecision } from "@/features/attendance";
import type { OvertimeRequest } from "../types";
import { minutesLabel, overtimeTimes } from "../utils";

function OvertimeSummary({ item }: { item: OvertimeRequest }) {
  return (
    <>
      <span className="font-semibold">{item.fullName}</span>
      <span>
        Lembur {item.number}, {minutesLabel(item.minutes)}
      </span>
      <span>{overtimeTimes(item)}</span>
    </>
  );
}

export function OvertimeApprovalCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: OvertimeRequest;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Lembur ${item.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <OvertimeSummary item={item} />
        <span className="text-muted-foreground">Pekerjaan: {item.reason}</span>
        <span className="text-muted-foreground">{OVERTIME_DAY_KIND_LABEL[item.dayKind]}</span>
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="lembur"
        fingerprint={fingerprint}
        face={face}
        summary={<OvertimeSummary item={item} />}
      />
    </li>
  );
}
