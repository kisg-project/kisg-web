"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  ArrowTurnBackwardIcon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Download04Icon,
  LockIcon,
  PencilEdit01Icon,
  PlusSignIcon,
  SentIcon,
  Award01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { NoteField, ServerError } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { GRADE_LABEL, MAX_GOALS, SCORES, SCORE_LABEL, type Score } from "@/config/performance";
import { downloadReport } from "@/lib/export/download";
import { cn } from "@/lib/utils";
import {
  acknowledgeReviewAction,
  finalizeReviewAction,
  returnReviewAction,
  saveGoalsAction,
  submitGoalsAction,
  submitManagerAction,
  submitSelfAction,
} from "../actions";
import { reviewReport } from "../export";
import { goalsSchema, managerScoresSchema, scoresSchema } from "../schemas";
import type { PerformanceItem, PerformanceReview } from "../types";
import { formatScore, previewScore, weightTotal } from "../utils";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function errorsOf(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "form";
    errors[key] ??= issue.message;
  }
  return errors;
}

interface GoalDraft {
  key: number;
  title: string;
  target: string;
  weight: number;
}

export function GoalsDialog({ review }: { review: PerformanceReview }) {
  const goals = review.items.filter((item) => item.kind === "sasaran");
  const counter = useRef(0);
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<GoalDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Sasaran disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveGoalsAction, { onSuccess: done });
  const nextKey = () => {
    counter.current += 1;
    return counter.current;
  };
  const total = weightTotal(drafts);
  const update = (key: number, patch: Partial<GoalDraft>) => {
    setDrafts((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          reset();
          setErrors({});
          setDrafts(
            goals.length > 0
              ? goals.map((item) => ({
                  key: nextKey(),
                  title: item.title,
                  target: item.description ?? "",
                  weight: item.weight ?? 0,
                }))
              : [{ key: nextKey(), title: "", target: "", weight: 100 }],
          );
        }
        setOpen(next);
      }}
      title={`Sasaran kerja ${review.fullName}`}
      description="Total bobot semua sasaran 100 persen."
      icon={Target02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant={goals.length > 0 ? "outline" : "default"}>
          <Icon icon={goals.length > 0 ? PencilEdit01Icon : Target02Icon} size={16} />
          {goals.length > 0 ? "Ubah sasaran" : "Susun sasaran"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Sasaran kerja ${review.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            reviewId: review.id,
            goals: drafts.map((item) => ({
              title: item.title,
              target: item.target,
              weight: item.weight,
            })),
          };
          const check = goalsSchema.safeParse(input);
          if (!check.success) {
            setErrors(errorsOf(check.error.issues));
            return;
          }
          setErrors({});
          execute(input);
        }}
      >
        <ol className="grid gap-3">
          {drafts.map((item, index) => {
            const number = String(index + 1);
            return (
              <li
                key={item.key}
                className="grid gap-3 rounded-lg border border-(--line-strong) p-3"
              >
                <TextField
                  label={`Sasaran ${number}`}
                  value={item.title}
                  error={errors[`goals.${String(index)}.title`]}
                  onChange={(event) => {
                    update(item.key, { title: event.target.value });
                  }}
                />
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
                  <TextField
                    label={`Target ${number} (opsional)`}
                    value={item.target}
                    error={errors[`goals.${String(index)}.target`]}
                    onChange={(event) => {
                      update(item.key, { target: event.target.value });
                    }}
                  />
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor={`bobot-${review.id}-${String(item.key)}`}>Bobot {number}</Label>
                    <NumberInput
                      id={`bobot-${review.id}-${String(item.key)}`}
                      suffix="%"
                      value={item.weight}
                      aria-invalid={errors[`goals.${String(index)}.weight`] ? true : undefined}
                      onValueChange={(value) => {
                        update(item.key, { weight: value });
                      }}
                    />
                    {errors[`goals.${String(index)}.weight`] ? (
                      <p className="text-xs text-destructive">
                        {errors[`goals.${String(index)}.weight`]}
                      </p>
                    ) : null}
                  </div>
                </div>
                {drafts.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-self-end"
                    onClick={() => {
                      setDrafts((list) => list.filter((entry) => entry.key !== item.key));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                    Hapus sasaran {number}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={drafts.length >= MAX_GOALS}
            onClick={() => {
              setDrafts((list) => [...list, { key: nextKey(), title: "", target: "", weight: 0 }]);
            }}
          >
            <Icon icon={PlusSignIcon} size={16} />
            Tambah sasaran
          </Button>
          <p
            role="status"
            className={cn(
              "text-sm tabular-nums",
              total === 100 ? "text-muted-foreground" : "font-medium text-destructive",
            )}
          >
            Total bobot {total}%
          </p>
        </div>
        {errors.goals ? <p className="text-xs text-destructive">{errors.goals}</p> : null}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan sasaran"
        />
      </form>
    </FormDialog>
  );
}

export function SubmitGoalsButton({ review }: { review: PerformanceReview }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Sasaran dikirim ke karyawan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(submitGoalsAction, {
    onSuccess: done,
  });
  const ready =
    weightTotal(
      review.items
        .filter((item) => item.kind === "sasaran")
        .map((item) => ({ weight: item.weight ?? 0 })),
    ) === 100;
  if (!ready) return null;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title="Kirim sasaran?"
      description={`${review.fullName} bisa mulai mengisi penilaian diri. Sasaran tidak bisa diubah lagi.`}
      confirmLabel="Kirim"
      busyLabel="Mengirim"
      icon={SentIcon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ reviewId: review.id });
      }}
      trigger={
        <Button type="button">
          <Icon icon={SentIcon} size={16} />
          Kirim sasaran
        </Button>
      }
    />
  );
}

function ScorePicker({
  item,
  value,
  error,
  onChange,
}: {
  item: PerformanceItem;
  value: Score | undefined;
  error?: string;
  onChange: (value: Score) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + SCORES.length) % SCORES.length;
    const score = SCORES[next];
    if (score === undefined) return;
    onChange(score);
    refs.current[next]?.focus();
  };
  return (
    <div className="grid gap-1.5">
      <div
        role="radiogroup"
        aria-label={`Nilai ${item.title}`}
        aria-invalid={error ? true : undefined}
        className="grid grid-cols-5 gap-1.5"
      >
        {SCORES.map((score, index) => {
          const checked = value === score;
          return (
            <button
              key={score}
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${String(score)}, ${SCORE_LABEL[score]}`}
              title={SCORE_LABEL[score]}
              tabIndex={checked || (value === undefined && index === 0) ? 0 : -1}
              className={cn(
                "min-h-11 rounded-lg border text-sm font-semibold tabular-nums transition-colors active:scale-95",
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-(--line-strong) bg-background hover:bg-muted",
              )}
              onClick={() => {
                onChange(score);
              }}
              onKeyDown={(event) => {
                move(event, index);
              }}
            >
              {score}
            </button>
          );
        })}
      </div>
      <p className="text-[0.6875rem] text-muted-foreground">
        {value ? SCORE_LABEL[value] : "1 jauh di bawah harapan, 5 jauh di atas harapan"}
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function ScoreDialog({
  review,
  mode,
}: {
  review: PerformanceReview;
  mode: "diri" | "atasan";
}) {
  const manager = mode === "atasan";
  const [open, setOpen] = useState(false);
  const [scores, setScores] = useState<Record<string, Score | undefined>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(
    manager ? "Nilai dikirim ke HR." : "Penilaian diri dikirim ke atasan.",
    () => {
      setOpen(false);
    },
  );
  const self = useAction(submitSelfAction, { onSuccess: done });
  const boss = useAction(submitManagerAction, { onSuccess: done });
  const action = manager ? boss : self;
  const preview = previewScore(review.items, scores, review.goalWeight);
  const sections = [
    { label: "Sasaran kerja", items: review.items.filter((item) => item.kind === "sasaran") },
    { label: "Kompetensi", items: review.items.filter((item) => item.kind === "kompetensi") },
  ].filter((section) => section.items.length > 0);
  const title = manager ? `Nilai ${review.fullName}` : "Penilaian diri";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          self.reset();
          boss.reset();
          setErrors({});
          setScores(
            Object.fromEntries(
              review.items.map((item) => [
                item.id,
                (manager ? item.managerScore : item.selfScore) ?? undefined,
              ]),
            ),
          );
          setNotes(
            Object.fromEntries(
              review.items.map((item) => [
                item.id,
                (manager ? item.managerNote : item.selfNote) ?? "",
              ]),
            ),
          );
          setComment((manager ? review.managerComment : review.selfComment) ?? "");
        }
        setOpen(next);
      }}
      title={title}
      description={
        manager
          ? `${review.cycleName}. Nilai dikirim ke HR untuk dikunci.`
          : `${review.cycleName}. Nilai Anda dilihat atasan sebagai pembanding.`
      }
      icon={Award01Icon}
      busy={action.isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={Award01Icon} size={16} />
          {manager ? "Beri nilai" : "Isi penilaian diri"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            reviewId: review.id,
            scores: review.items.map((item) => ({
              id: item.id,
              score: scores[item.id] ?? 0,
              note: notes[item.id] ?? "",
            })),
            comment,
          };
          const check = (manager ? managerScoresSchema : scoresSchema).safeParse(input);
          if (!check.success) {
            const found = errorsOf(check.error.issues);
            const missing = review.items.filter((item) => !scores[item.id]);
            for (const item of missing) found[`item.${item.id}`] = "Pilih nilai.";
            setErrors(found);
            return;
          }
          setErrors({});
          if (manager) boss.execute({ ...input, comment });
          else self.execute(input);
        }}
      >
        {sections.map((section) => (
          <fieldset key={section.label} className="grid gap-3">
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">
              {section.label}
            </legend>
            {section.items.map((item) => (
              <div
                key={item.id}
                className="grid gap-2 rounded-lg border border-(--line-strong) p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 text-[0.8125rem] font-medium [overflow-wrap:anywhere]">
                    {item.title}
                  </p>
                  <div className="flex shrink-0 gap-1 text-[0.6875rem] text-muted-foreground">
                    {item.weight === null ? null : (
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground tabular-nums">
                        Bobot {item.weight}%
                      </span>
                    )}
                    {manager && item.selfScore !== null ? (
                      <span className="rounded-md border border-(--line-strong) px-1.5 py-0.5 text-foreground tabular-nums">
                        Diri {item.selfScore}
                      </span>
                    ) : null}
                  </div>
                </div>
                {item.description ? (
                  <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
                    {item.kind === "sasaran" ? `Target: ${item.description}` : item.description}
                  </p>
                ) : null}
                {manager && item.selfNote ? (
                  <p className="text-xs [overflow-wrap:anywhere]">Catatan diri: {item.selfNote}</p>
                ) : null}
                <ScorePicker
                  item={item}
                  value={scores[item.id]}
                  error={errors[`item.${item.id}`]}
                  onChange={(value) => {
                    setScores((current) => ({ ...current, [item.id]: value }));
                  }}
                />
                <TextField
                  label={`Catatan ${item.title} (opsional)`}
                  value={notes[item.id] ?? ""}
                  onChange={(event) => {
                    setNotes((current) => ({ ...current, [item.id]: event.target.value }));
                  }}
                />
              </div>
            ))}
          </fieldset>
        ))}
        {manager ? (
          <p role="status" className="rounded-lg bg-(--band-soft) px-3 py-2 text-sm tabular-nums">
            {preview.final === null || !preview.grade
              ? "Nilai akhir tampil setelah semua butir dinilai."
              : `Nilai akhir ${formatScore(preview.final)}, predikat ${preview.grade} (${GRADE_LABEL[preview.grade]})`}
          </p>
        ) : null}
        <NoteField
          id={`komentar-${mode}-${review.id}`}
          label={manager ? "Catatan atasan" : "Komentar (opsional)"}
          value={comment}
          onChange={setComment}
          error={errors.comment}
        />
        <ServerError message={action.result.serverError} />
        <FormDialogFooter
          busy={action.isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel={manager ? "Kirim nilai" : "Kirim penilaian"}
          busyLabel="Mengirim"
        />
      </form>
    </FormDialog>
  );
}

export function ReturnReviewDialog({ review }: { review: PerformanceReview }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const done = useDone("Penilaian dikembalikan ke atasan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(returnReviewAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Kembalikan ke atasan?"
      description="Nilai atasan dihapus dan harus diisi ulang."
      icon={ArrowTurnBackwardIcon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={ArrowTurnBackwardIcon} size={16} />
          Kembalikan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Kembalikan penilaian ${review.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setError("Tulis alasan pengembalian minimal 5 karakter.");
            return;
          }
          setError(undefined);
          execute({ reviewId: review.id, note });
        }}
      >
        <NoteField
          id={`kembali-${review.id}`}
          label="Alasan pengembalian"
          value={note}
          onChange={setNote}
          error={error}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Kembalikan"
          tone="danger"
        />
      </form>
    </FormDialog>
  );
}

export function FinalizeReviewDialog({ review }: { review: PerformanceReview }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const done = useDone("Hasil penilaian dikunci.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(finalizeReviewAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          reset();
        }
        setOpen(next);
      }}
      title="Kunci hasil penilaian?"
      description={`${review.fullName} bisa melihat nilai dan catatan atasan.`}
      icon={LockIcon}
      busy={isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={LockIcon} size={16} />
          Kunci hasil
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Kunci penilaian ${review.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          execute({ reviewId: review.id, note });
        }}
      >
        <NoteField
          id={`kunci-${review.id}`}
          label="Catatan HR (opsional)"
          value={note}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Kunci hasil"
          busyLabel="Mengunci"
        />
      </form>
    </FormDialog>
  );
}

export function AcknowledgeDialog({ review }: { review: PerformanceReview }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const done = useDone("Hasil penilaian disetujui.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(acknowledgeReviewAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setComment("");
          reset();
        }
        setOpen(next);
      }}
      title="Setujui hasil penilaian?"
      description="Tanggapan Anda tersimpan bersama hasil penilaian."
      icon={CheckmarkCircle02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={CheckmarkCircle02Icon} size={16} />
          Setujui hasil
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Setujui hasil penilaian"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          execute({ reviewId: review.id, comment });
        }}
      >
        <NoteField
          id={`setuju-${review.id}`}
          label="Tanggapan (opsional)"
          value={comment}
          onChange={setComment}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Setujui"
          busyLabel="Menyimpan"
        />
      </form>
    </FormDialog>
  );
}

export function ReviewPdfButton({ review }: { review: PerformanceReview }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        downloadReport(reviewReport(review, new Date().toISOString()), "pdf")
          .then(() => {
            toast.success("File PDF diunduh.");
          })
          .catch(() => {
            toast.error("PDF hasil penilaian gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh hasil"}
    </Button>
  );
}
