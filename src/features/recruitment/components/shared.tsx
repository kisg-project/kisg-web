"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { StarIcon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import {
  INTERVIEW_RESULTS,
  INTERVIEW_RESULT_LABEL,
  type InterviewResult,
} from "@/config/recruitment";
import { scoreInterviewAction } from "../actions";
import { scoreInterviewSchema } from "../schemas";

export { Choice, NoteField, ServerError, issuesByField };

export function useRefresh(message: string, done?: () => void) {
  const router = useRouter();
  return () => {
    done?.();
    if (message) toast.success(message);
    router.refresh();
  };
}

export function ScoreDialog({
  interviewId,
  candidateName,
  round,
  current,
}: {
  interviewId: string;
  candidateName: string;
  round: number;
  current: { score: number | null; result: InterviewResult | null; notes: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState("");
  const [result, setResult] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const {
    execute,
    isExecuting,
    result: response,
    reset,
  } = useAction(scoreInterviewAction, {
    onSuccess: useRefresh("Nilai wawancara disimpan.", () => {
      setOpen(false);
    }),
  });
  const title = `Nilai wawancara ${candidateName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setScore(current.score ? String(current.score) : "");
          setResult(current.result ?? "");
          setNotes(current.notes ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Wawancara tahap ${String(round)}.`}
      icon={StarIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={StarIcon} size={16} />
          {current.score ? "Ubah nilai" : "Beri nilai"}
          <span className="sr-only"> tahap {round}</span>
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            interviewId,
            score: score ? Number(score) : Number.NaN,
            result,
            notes,
          };
          const check = scoreInterviewSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, result: check.data.result });
        }}
      >
        <Choice
          id={`nilai-${interviewId}`}
          label="Nilai"
          value={score}
          onChange={setScore}
          error={errors.score}
          options={[5, 4, 3, 2, 1].map((value) => ({
            value: String(value),
            label: `${String(value)} dari 5`,
          }))}
        />
        <Choice
          id={`hasil-${interviewId}`}
          label="Hasil"
          value={result}
          onChange={setResult}
          error={errors.result}
          options={INTERVIEW_RESULTS.map((value) => ({
            value,
            label: INTERVIEW_RESULT_LABEL[value],
          }))}
        />
        <NoteField
          id={`catatan-nilai-${interviewId}`}
          label="Catatan penilaian"
          value={notes}
          onChange={setNotes}
          error={errors.notes}
        />
        <ServerError message={response.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan nilai"
        />
      </form>
    </FormDialog>
  );
}
