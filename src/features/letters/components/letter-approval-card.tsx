import { ExceptionDecision } from "@/features/attendance";
import type { Letter } from "../types";

function LetterSummary({ letter }: { letter: Letter }) {
  return (
    <>
      <span className="font-semibold">{letter.fullName}</span>
      <span>
        {letter.typeName} {letter.number}
      </span>
      <span>Keperluan: {letter.purpose}</span>
    </>
  );
}

export function LetterApprovalCard({
  letter,
  fingerprint,
  face,
  context,
}: {
  letter: Letter;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Surat ${letter.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <LetterSummary letter={letter} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      {letter.body ? (
        <div
          role="region"
          tabIndex={0}
          aria-label={`Isi ${letter.number}`}
          className="max-h-64 overflow-y-auto rounded-lg border border-(--line-strong) p-3 text-[0.8125rem] [overflow-wrap:anywhere] whitespace-pre-line"
        >
          {letter.body}
        </div>
      ) : null}
      <ExceptionDecision
        id={letter.id}
        docType="surat_hr"
        fingerprint={fingerprint}
        face={face}
        summary={<LetterSummary letter={letter} />}
      />
    </li>
  );
}
