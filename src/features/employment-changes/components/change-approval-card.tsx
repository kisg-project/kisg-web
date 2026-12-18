import { ExceptionDecision } from "@/features/attendance";
import type { EmploymentChange } from "../types";
import { changeMeta, changeRows } from "../utils";

function ChangeSummary({ change }: { change: EmploymentChange }) {
  return (
    <>
      <span className="font-semibold">{change.fullName}</span>
      <span>{changeMeta(change)}</span>
      {changeRows(change).map((row) => (
        <span key={row.label} className="[overflow-wrap:anywhere] tabular-nums">
          {row.label}: {row.from} menjadi {row.to}
        </span>
      ))}
      <span className="[overflow-wrap:anywhere]">Alasan: {change.reason}</span>
      {change.submittedByName ? <span>Diajukan {change.submittedByName}</span> : null}
    </>
  );
}

export function ChangeApprovalCard({
  change,
  fingerprint,
  face,
  context,
}: {
  change: EmploymentChange;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Mutasi karyawan ${change.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <ChangeSummary change={change} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={change.id}
        docType="mutasi_karyawan"
        fingerprint={fingerprint}
        face={face}
        summary={<ChangeSummary change={change} />}
      />
    </li>
  );
}
