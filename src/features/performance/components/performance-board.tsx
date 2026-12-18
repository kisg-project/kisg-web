"use client";

import { useMemo, useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { Award01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { ExportButtons } from "@/components/shared/export-buttons";
import { Choice } from "@/components/shared/form-bits";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { REVIEW_STATUS_LABEL, REVIEW_STATUSES } from "@/config/performance";
import { formatDateWIB } from "@/lib/format";
import { exportPerformanceAction } from "../actions";
import type { PerformanceBoard } from "../queries";
import type { PerformanceReview } from "../types";
import { actionFor, formatScore, reviewMeta } from "../utils";
import { CloseCycleDialog, OpenCycleDialog, TemplateDialog, WeightDialog } from "./cycle-dialogs";
import { ReviewDetail } from "./review-detail";
import {
  AcknowledgeDialog,
  FinalizeReviewDialog,
  GoalsDialog,
  ReturnReviewDialog,
  ReviewPdfButton,
  ScoreDialog,
  SubmitGoalsButton,
} from "./review-dialogs";

type View = "saya" | "tim" | "semua";
const VIEW_LABEL: Record<View, string> = {
  saya: "Penilaian saya",
  tim: "Tim saya",
  semua: "Semua karyawan",
};

function ReviewActions({ review, isHr }: { review: PerformanceReview; isHr: boolean }) {
  const action = actionFor(review, isHr);
  const pdf = review.status === "selesai" ? <ReviewPdfButton review={review} /> : null;
  switch (action) {
    case "susun_sasaran":
      return (
        <>
          <GoalsDialog review={review} />
          <SubmitGoalsButton review={review} />
        </>
      );
    case "nilai_diri":
      return <ScoreDialog review={review} mode="diri" />;
    case "nilai_atasan":
      return <ScoreDialog review={review} mode="atasan" />;
    case "tinjau":
      return (
        <>
          <ReturnReviewDialog review={review} />
          <FinalizeReviewDialog review={review} />
        </>
      );
    case "setujui":
      return (
        <>
          {pdf}
          <AcknowledgeDialog review={review} />
        </>
      );
    default:
      return pdf;
  }
}

function statusBadge(review: PerformanceReview) {
  if (review.status === "selesai" && review.grade) {
    return (
      <Badge variant="outline" className="tabular-nums">
        {review.grade} {formatScore(review.finalScore)}
      </Badge>
    );
  }
  return <Badge variant="outline">{REVIEW_STATUS_LABEL[review.status]}</Badge>;
}

export function PerformanceBoardView({
  board,
  today,
  focusId,
}: {
  board: PerformanceBoard;
  today: string;
  focusId: string | null;
}) {
  const views = useMemo(() => {
    const list: View[] = [];
    if (board.assessed || board.reviews.some((review) => review.isMine)) list.push("saya");
    if (board.reviews.some((review) => !review.isMine && review.canAppraise)) list.push("tim");
    if (board.isHr) list.push("semua");
    return list.length > 0 ? list : (["saya"] as View[]);
  }, [board]);
  const firstAction = board.reviews.find((review) => actionFor(review, board.isHr) !== null);
  const focused = board.reviews.find((review) => review.id === focusId) ?? null;
  const initialView: View = (() => {
    const target = focused ?? firstAction;
    if (!target) return views[0] ?? "saya";
    if (target.isMine && views.includes("saya")) return "saya";
    if (target.canAppraise && views.includes("tim")) return "tim";
    return views.includes("semua") ? "semua" : (views[0] ?? "saya");
  })();
  const [view, setView] = useState<View>(initialView);
  const [cycleId, setCycleId] = useState(
    focused?.cycleId ?? board.openCycle?.id ?? board.cycles[0]?.id ?? "",
  );
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("semua");
  const exporter = useAction(exportPerformanceAction);
  const cycle = board.cycles.find((item) => item.id === cycleId) ?? null;
  const needle = query.trim().toLowerCase();
  const inView = (review: PerformanceReview) => {
    if (view === "saya") return review.isMine;
    if (view === "tim") return !review.isMine && review.canAppraise;
    return true;
  };
  const scoped = board.reviews.filter(
    (review) =>
      inView(review) &&
      (view === "saya" || review.cycleId === cycleId) &&
      (!needle ||
        review.fullName.toLowerCase().includes(needle) ||
        (review.nip ?? "").toLowerCase().includes(needle)),
  );
  const visible = scoped.filter((review) => status === "semua" || review.status === status);
  const pending = board.openCycle
    ? board.reviews.filter(
        (review) => review.cycleId === board.openCycle?.id && review.status !== "selesai",
      ).length
    : 0;
  return (
    <div className="grid gap-4">
      {board.isHr || board.canTemplate || board.canWeight ? (
        <div role="group" aria-label="Pengaturan penilaian" className="flex flex-wrap gap-2">
          {board.isHr && !board.openCycle ? (
            <OpenCycleDialog today={today} goalWeight={board.goalWeight} />
          ) : null}
          {board.isHr && board.openCycle ? (
            <CloseCycleDialog cycle={board.openCycle} pending={pending} />
          ) : null}
          {board.canTemplate ? <TemplateDialog board={board} /> : null}
          {board.canWeight ? <WeightDialog goalWeight={board.goalWeight} /> : null}
        </div>
      ) : null}
      {board.openCycle ? (
        <section
          aria-label="Periode berjalan"
          className="grid gap-1 rounded-xl border border-(--line-strong) bg-(--band-soft) p-3 text-[0.8125rem]"
        >
          <p className="font-semibold">{board.openCycle.name}</p>
          <p className="text-muted-foreground">
            Penilaian diri sampai {formatDateWIB(board.openCycle.selfDue)}, penilaian atasan sampai{" "}
            {formatDateWIB(board.openCycle.managerDue)}. Bobot sasaran {board.openCycle.goalWeight}
            %, kompetensi {100 - board.openCycle.goalWeight}%.
          </p>
        </section>
      ) : null}
      {views.length > 1 ? (
        <div role="group" aria-label="Tampilan penilaian" className="flex flex-wrap gap-2">
          {views.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={view === value ? "default" : "outline"}
              aria-pressed={view === value}
              onClick={() => {
                setView(value);
              }}
            >
              {VIEW_LABEL[value]}
            </Button>
          ))}
        </div>
      ) : null}
      {view !== "saya" ? (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,14rem)_minmax(0,1fr)] sm:items-end">
          {board.cycles.length > 0 ? (
            <Choice
              id="penilaian-periode"
              label="Periode"
              value={cycleId}
              onChange={setCycleId}
              options={board.cycles.map((item) => ({ value: item.id, label: item.name }))}
            />
          ) : null}
          <Choice
            id="penilaian-tahap"
            label="Tahap"
            value={status}
            onChange={setStatus}
            options={[
              { value: "semua", label: "Semua tahap" },
              ...REVIEW_STATUSES.map((value) => ({ value, label: REVIEW_STATUS_LABEL[value] })),
            ]}
          />
          <TextField
            label="Cari nama atau NIP"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
      ) : null}
      {view === "semua" && cycle ? (
        <ExportButtons
          label="rekap penilaian"
          onExport={async (format) => {
            const result = await exporter.executeAsync({ cycleId: cycle.id, format });
            if (result.serverError) toast.error(result.serverError);
            return result.data;
          }}
        />
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title={
            board.cycles.length === 0 ? "Belum ada periode penilaian." : "Tidak ada penilaian."
          }
          description={
            board.cycles.length === 0
              ? board.isHr
                ? "Buka periode dari tombol Buka periode."
                : "Penilaian tampil di sini setelah HR membuka periode."
              : view === "saya"
                ? "Penilaian Anda tampil di sini setelah periode dibuka."
                : "Ubah periode, tahap, atau kata pencarian."
          }
        />
      ) : (
        <ul aria-label={VIEW_LABEL[view]} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((review) => (
            <DetailCard
              key={review.id}
              itemLabel={`Penilaian ${review.fullName} ${review.cycleName}`}
              title={review.isMine && view === "saya" ? review.cycleName : review.fullName}
              meta={reviewMeta(review)}
              defaultOpen={review.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={Award01Icon} size={20} />
                </span>
              }
              status={statusBadge(review)}
              dialogTitle={`Penilaian ${review.fullName}`}
              dialogDescription={`${review.cycleName}, ${REVIEW_STATUS_LABEL[review.status].toLowerCase()}`}
              dialogIcon={Award01Icon}
              actions={<ReviewActions review={review} isHr={board.isHr} />}
            >
              <ReviewDetail review={review} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
