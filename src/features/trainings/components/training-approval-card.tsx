import { ExceptionDecision } from "@/features/attendance";
import { formatRupiah } from "@/lib/format";
import type { TrainingRequest } from "../types";
import { trainingDates } from "../utils";

function TrainingSummary({ request }: { request: TrainingRequest }) {
  return (
    <>
      <span className="font-semibold">{request.fullName}</span>
      <span>
        {request.number}, {request.title}
      </span>
      <span>
        {request.organizer}, {trainingDates(request)}
      </span>
      <span>Biaya {formatRupiah(request.cost)}</span>
      <span className="[overflow-wrap:anywhere] whitespace-pre-line">Alasan: {request.reason}</span>
    </>
  );
}

export function TrainingApprovalCard({
  request,
  fingerprint,
  face,
  context,
}: {
  request: TrainingRequest;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Pengajuan pelatihan ${request.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <TrainingSummary request={request} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={request.id}
        docType="pelatihan"
        fingerprint={fingerprint}
        face={face}
        summary={<TrainingSummary request={request} />}
      />
    </li>
  );
}
