import { ExceptionDecision } from "@/features/attendance";
import type { LeaveRequest } from "../types";
import { ATTACHMENT_PATH, daysLabel, leaveDates } from "../utils";

function LeaveSummary({ item }: { item: LeaveRequest }) {
  return (
    <>
      <span className="font-semibold">{item.fullName}</span>
      <span>
        {item.typeName} {item.number}, {daysLabel(item.days)}
      </span>
      <span>{leaveDates(item)}</span>
    </>
  );
}

export function LeaveApprovalCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: LeaveRequest;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Cuti ${item.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <LeaveSummary item={item} />
        <span className="text-muted-foreground">Alasan: {item.reason}</span>
        {item.handover ? (
          <span className="text-muted-foreground">Serah terima: {item.handover}</span>
        ) : null}
        <span className="text-muted-foreground">
          {item.usesBalance
            ? "Memotong saldo cuti"
            : item.paid
              ? "Tidak memotong saldo"
              : "Tidak dibayar"}
        </span>
        {item.attachmentPath ? (
          <a
            href={`${ATTACHMENT_PATH}?cuti=${item.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center font-medium underline underline-offset-2"
          >
            Buka lampiran {item.number}
          </a>
        ) : null}
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="cuti"
        fingerprint={fingerprint}
        face={face}
        summary={<LeaveSummary item={item} />}
      />
    </li>
  );
}
