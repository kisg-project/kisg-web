import type { ReactNode } from "react";
import { DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Badge } from "@/components/ui/badge";
import { GRADE_LABEL, REVIEW_STATUS_LABEL, SCORE_LABEL } from "@/config/performance";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { PerformanceItem, PerformanceReview } from "../types";
import { formatScore, waitingOn } from "../utils";

function ScoreChip({ label, score }: { label: string; score: PerformanceItem["selfScore"] }) {
  if (score === null) return null;
  return (
    <span
      className="rounded-md border border-(--line-strong) px-1.5 py-0.5 text-foreground tabular-nums"
      title={SCORE_LABEL[score]}
    >
      {label} {score}
    </span>
  );
}

function ItemList({ items, label }: { items: readonly PerformanceItem[]; label: string }) {
  return (
    <ul aria-label={label} className="grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="grid gap-1 rounded-lg border border-(--line-strong) p-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 text-[0.8125rem] font-medium [overflow-wrap:anywhere]">
              {item.title}
            </p>
            <div className="flex shrink-0 flex-wrap gap-1 text-[0.6875rem] text-muted-foreground">
              {item.weight === null ? null : (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground tabular-nums">
                  Bobot {item.weight}%
                </span>
              )}
              <ScoreChip label="Diri" score={item.selfScore} />
              <ScoreChip label="Atasan" score={item.managerScore} />
            </div>
          </div>
          {item.description ? (
            <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
              {item.kind === "sasaran" ? `Target: ${item.description}` : item.description}
            </p>
          ) : null}
          {item.selfNote ? (
            <p className="text-xs [overflow-wrap:anywhere]">Catatan diri: {item.selfNote}</p>
          ) : null}
          {item.managerNote ? (
            <p className="text-xs [overflow-wrap:anywhere]">Catatan atasan: {item.managerNote}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function notesOf(review: PerformanceReview): [string, string][] {
  const rows: [string, string | null][] = [
    ["Karyawan", review.selfComment],
    ["Atasan", review.managerComment],
    ["HR", review.hrNote],
    ["Tanggapan", review.employeeComment],
  ];
  return rows.flatMap(([label, value]) => (value ? [[label, value] as [string, string]] : []));
}

export function ReviewDetail({ review }: { review: PerformanceReview }) {
  const goals = review.items.filter((item) => item.kind === "sasaran");
  const competencies = review.items.filter((item) => item.kind === "kompetensi");
  const rows: [string, ReactNode][] = [
    ["Periode", `${formatDateWIB(review.periodStart)} sampai ${formatDateWIB(review.periodEnd)}`],
    ["Jabatan", review.positionTitle ?? "Tanpa jabatan"],
    ["Penilai", review.appraiserName ?? "HR"],
    ["Tahap", REVIEW_STATUS_LABEL[review.status]],
    ["Keterangan", waitingOn(review)],
  ];
  if (review.finalizedAt) rows.push(["Dikunci", formatDateTimeWIB(review.finalizedAt)]);
  if (review.acknowledgedAt) rows.push(["Disetujui", formatDateTimeWIB(review.acknowledgedAt)]);
  return (
    <div className="grid gap-4">
      {review.finalScore !== null && review.grade ? (
        <section
          aria-label="Hasil penilaian"
          className="grid grid-cols-3 gap-2 rounded-xl bg-(--band-soft) p-3 text-center"
        >
          <div className="grid gap-0.5">
            <p className="text-[0.6875rem] text-muted-foreground">Nilai sasaran</p>
            <p className="text-base font-semibold tabular-nums">{formatScore(review.goalScore)}</p>
          </div>
          <div className="grid gap-0.5">
            <p className="text-[0.6875rem] text-muted-foreground">Nilai kompetensi</p>
            <p className="text-base font-semibold tabular-nums">
              {formatScore(review.competencyScore)}
            </p>
          </div>
          <div className="grid gap-0.5">
            <p className="text-[0.6875rem] text-muted-foreground">Nilai akhir</p>
            <p className="text-base font-semibold tabular-nums">
              {formatScore(review.finalScore)}{" "}
              <Badge variant="outline" title={GRADE_LABEL[review.grade]}>
                {review.grade}
              </Badge>
            </p>
          </div>
        </section>
      ) : null}
      <DetailRows rows={rows} />
      <DetailSection title={`Sasaran kerja (bobot ${String(review.goalWeight)}%)`}>
        {goals.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {review.isMine && review.status === "sasaran"
              ? "Sasaran sedang disusun atasan."
              : "Belum ada sasaran."}
          </p>
        ) : (
          <ItemList items={goals} label="Sasaran kerja" />
        )}
      </DetailSection>
      <DetailSection title={`Kompetensi (bobot ${String(100 - review.goalWeight)}%)`}>
        <ItemList items={competencies} label="Kompetensi" />
      </DetailSection>
      {review.selfComment || review.managerComment || review.hrNote || review.employeeComment ? (
        <DetailSection title="Catatan">
          <DetailRows rows={notesOf(review)} />
        </DetailSection>
      ) : null}
    </div>
  );
}
