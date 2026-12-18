import { ExceptionDecision } from "@/features/attendance";
import { WARNING_LEVEL_LABEL } from "@/config/warnings";
import { formatDateWIB } from "@/lib/format";
import type { WarningLetter } from "../types";
import { EvidenceList } from "./warning-detail";

function WarningSummary({ letter }: { letter: WarningLetter }) {
  return (
    <>
      <span className="font-semibold">{letter.fullName}</span>
      <span>
        {letter.number}, {WARNING_LEVEL_LABEL[letter.level]}, kejadian{" "}
        {formatDateWIB(letter.incidentOn)}
      </span>
      <span className="[overflow-wrap:anywhere]">Pelanggaran: {letter.violation}</span>
      <span className="[overflow-wrap:anywhere] whitespace-pre-line">
        Kronologi: {letter.chronology}
      </span>
      {letter.level !== letter.suggestedLevel ? (
        <span>
          Dinaikkan dari {WARNING_LEVEL_LABEL[letter.suggestedLevel]} karena pelanggaran berat.
        </span>
      ) : null}
      {letter.submittedByName ? <span>Diajukan {letter.submittedByName}</span> : null}
    </>
  );
}

export function WarningApprovalCard({
  letter,
  fingerprint,
  face,
  context,
}: {
  letter: WarningLetter;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Surat peringatan ${letter.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <WarningSummary letter={letter} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <EvidenceList letter={letter} />
      <ExceptionDecision
        id={letter.id}
        docType="surat_peringatan"
        fingerprint={fingerprint}
        face={face}
        summary={<WarningSummary letter={letter} />}
      />
    </li>
  );
}
