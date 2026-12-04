"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { Clock01Icon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import { requestCorrectionAction } from "../actions/attendance";
import { correctionSchema, type CorrectionInput } from "../schemas/attendance";

function CorrectionForm({
  recordId,
  workDate,
  onDone,
}: {
  recordId: string;
  workDate: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const form = useForm<CorrectionInput>({
    resolver: zodResolver(correctionSchema),
    defaultValues: { recordId, workDate, clockOutTime: "", reason: "" },
  });
  const { execute, result, isExecuting } = useAction(requestCorrectionAction, {
    onSuccess() {
      toast.success("Koreksi jam pulang diajukan.");
      onDone();
      router.refresh();
    },
  });
  const reasonError = form.formState.errors.reason?.message;

  return (
    <form
      noValidate
      aria-label="Koreksi jam pulang"
      className="grid gap-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          execute(values);
        })(event);
      }}
    >
      <TextField
        label="Jam pulang sebenarnya"
        type="time"
        error={form.formState.errors.clockOutTime?.message}
        {...form.register("clockOutTime")}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="alasan-koreksi">Alasan</Label>
        <Textarea
          id="alasan-koreksi"
          rows={3}
          maxLength={500}
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={reasonError ? "alasan-koreksi-error" : undefined}
          {...form.register("reason")}
        />
        {reasonError ? (
          <p id="alasan-koreksi-error" className="text-sm text-destructive">
            {reasonError}
          </p>
        ) : null}
      </div>
      {result.serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {result.serverError}
        </p>
      ) : null}
      <FormDialogFooter
        busy={isExecuting}
        saveLabel="Ajukan koreksi"
        busyLabel="Mengirim"
        onCancel={onDone}
      />
    </form>
  );
}

export function CorrectionDialog({
  recordId,
  workDate,
  clockInAt,
}: {
  recordId: string;
  workDate: string;
  clockInAt: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Koreksi jam pulang"
      icon={Clock01Icon}
      description={`${formatDateWIB(workDate)}, masuk ${formatTimeWIB(clockInAt)}. Disetujui atasan sebelum tercatat.`}
      trigger={
        <Button
          type="button"
          size="sm"
          aria-label={`Ajukan koreksi jam pulang ${formatDateWIB(workDate)}`}
        >
          <Icon icon={Clock01Icon} aria-hidden="true" />
          Ajukan koreksi
        </Button>
      }
    >
      {open ? <CorrectionForm recordId={recordId} workDate={workDate} onDone={close} /> : null}
    </FormDialog>
  );
}
