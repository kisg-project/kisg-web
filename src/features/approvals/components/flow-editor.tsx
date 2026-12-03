"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  WorkflowSquare01Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  APPROVAL_DOC_HAS_AMOUNT,
  APPROVAL_DOC_LABEL,
  APPROVAL_MAX_STEPS,
  APPROVAL_STEP_KIND_LABEL,
  APPROVAL_STEP_KINDS,
} from "@/config/approvals";
import { formatRupiah } from "@/lib/format";
import { saveFlowAction } from "../actions/chain";
import type { ApprovalFlow } from "../queries/chain";
import { flowSchema, type FlowInput } from "../schemas/chain";

export interface FlowPosition {
  id: string;
  title: string;
}

function FlowDialog({
  flow,
  positions,
}: {
  flow: ApprovalFlow;
  positions: readonly FlowPosition[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const hasAmount = APPROVAL_DOC_HAS_AMOUNT[flow.docType];
  const docLabel = APPROVAL_DOC_LABEL[flow.docType];
  const defaults = (): FlowInput => ({
    docType: flow.docType,
    escalateHours: flow.escalateHours,
    reminderHours: flow.reminderHours,
    steps: flow.steps.map((step) => ({ ...step, label: "" })),
  });
  const form = useForm<FlowInput>({ resolver: zodResolver(flowSchema), defaultValues: defaults() });
  const steps = useFieldArray({ control: form.control, name: "steps" });
  const watched = useWatch({ control: form.control, name: "steps" });
  const { execute, isExecuting, result, reset } = useAction(saveFlowAction, {
    onSuccess() {
      toast.success("Alur persetujuan tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const iconButton =
    "hit-44 grid size-8 place-items-center rounded-lg border border-(--line-strong) bg-card text-muted-foreground transition-colors hover:bg-neutral-50 hover:text-foreground disabled:opacity-30 dark:hover:bg-neutral-800";

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults());
        else reset();
      }}
      title={`Alur ${docLabel.toLowerCase()}`}
      description="Langkah kosong naik ke atasan terdekat."
      icon={WorkflowSquare01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={`Ubah alur ${docLabel}`}>
          <Icon icon={WorkflowSquare01Icon} size={16} />
          Ubah alur
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Alur ${docLabel}`}
        className="grid gap-4 pt-1"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <ol aria-label="Langkah persetujuan" className="grid gap-3">
          {steps.fields.map((field, index) => {
            const number = String(index + 1);
            const kind = watched[index]?.kind;
            const stepErrors = errors.steps?.[index];
            return (
              <li
                key={field.id}
                aria-label={`Langkah ${number}`}
                className="grid gap-3 rounded-xl border border-(--line-strong) bg-(--band-soft) p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Langkah {number}</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      aria-label={`Naikkan langkah ${number}`}
                      className={iconButton}
                      disabled={index === 0}
                      onClick={() => {
                        steps.move(index, index - 1);
                      }}
                    >
                      <Icon icon={ArrowUp01Icon} size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Turunkan langkah ${number}`}
                      className={iconButton}
                      disabled={index === steps.fields.length - 1}
                      onClick={() => {
                        steps.move(index, index + 1);
                      }}
                    >
                      <Icon icon={ArrowDown01Icon} size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus langkah ${number}`}
                      className={`${iconButton} hover:bg-danger-50 hover:text-danger-700`}
                      disabled={steps.fields.length === 1}
                      onClick={() => {
                        steps.remove(index);
                      }}
                    >
                      <Icon icon={Delete02Icon} size={16} />
                    </button>
                  </div>
                </div>
                <Controller
                  control={form.control}
                  name={`steps.${index}.kind`}
                  render={({ field: kindField }) => (
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Label htmlFor={`${field.id}-jenis`}>Penyetuju langkah {number}</Label>
                      <Select
                        value={kindField.value}
                        onValueChange={(value) => {
                          kindField.onChange(value);
                          if (value === "atasan") form.setValue(`steps.${index}.positionId`, null);
                        }}
                      >
                        <SelectTrigger
                          id={`${field.id}-jenis`}
                          className="h-11 w-full rounded-md px-3"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          {APPROVAL_STEP_KINDS.map((item) => (
                            <SelectItem key={item} value={item} className="min-h-10">
                              {APPROVAL_STEP_KIND_LABEL[item]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                />
                {kind === "jabatan" ? (
                  <Controller
                    control={form.control}
                    name={`steps.${index}.positionId`}
                    render={({ field: positionField }) => (
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <Label htmlFor={`${field.id}-jabatan`}>Jabatan langkah {number}</Label>
                        <Select
                          value={positionField.value ?? ""}
                          onValueChange={positionField.onChange}
                        >
                          <SelectTrigger
                            id={`${field.id}-jabatan`}
                            className="h-11 w-full rounded-md px-3"
                            aria-invalid={stepErrors?.positionId ? true : undefined}
                          >
                            <SelectValue placeholder="Pilih jabatan" />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            {positions.map((position) => (
                              <SelectItem
                                key={position.id}
                                value={position.id}
                                className="min-h-10"
                              >
                                {position.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {stepErrors?.positionId ? (
                          <p className="text-sm text-destructive">
                            {stepErrors.positionId.message}
                          </p>
                        ) : null}
                      </div>
                    )}
                  />
                ) : null}
                {hasAmount ? (
                  <Controller
                    control={form.control}
                    name={`steps.${index}.minAmount`}
                    render={({ field: amountField }) => (
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <Label htmlFor={`${field.id}-nominal`}>Berlaku mulai nominal</Label>
                        <NumberInput
                          id={`${field.id}-nominal`}
                          prefix="Rp"
                          value={amountField.value ?? Number.NaN}
                          onValueChange={(value) => {
                            amountField.onChange(Number.isNaN(value) ? null : value);
                          }}
                        />
                        <p className="text-xs text-muted-foreground">Kosong: semua nominal.</p>
                      </div>
                    )}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
        {(errors.steps?.root?.message ?? errors.steps?.message) ? (
          <p className="text-sm text-destructive">
            {errors.steps.root?.message ?? errors.steps.message}
          </p>
        ) : null}
        <Button
          type="button"
          variant="outline"
          disabled={steps.fields.length >= APPROVAL_MAX_STEPS}
          onClick={() => {
            steps.append({ kind: "atasan", positionId: null, label: "", minAmount: null });
          }}
        >
          <Icon icon={Add01Icon} size={16} />
          Tambah langkah
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Batas waktu (jam)"
            type="number"
            inputMode="numeric"
            min={1}
            max={168}
            error={errors.escalateHours?.message}
            {...form.register("escalateHours", { valueAsNumber: true })}
          />
          <TextField
            label="Pengingat (jam)"
            type="number"
            inputMode="numeric"
            min={1}
            max={168}
            error={errors.reminderHours?.message}
            {...form.register("reminderHours", { valueAsNumber: true })}
          />
        </div>
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function FlowCard({
  flow,
  positions,
}: {
  flow: ApprovalFlow;
  positions: readonly FlowPosition[];
}) {
  const docLabel = APPROVAL_DOC_LABEL[flow.docType];
  const headingId = `alur-${flow.docType}`;
  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-xl border border-(--line-strong) bg-card"
    >
      <div className="flex items-center justify-between gap-3 border-b border-(--line-strong) bg-(--band-soft) px-4 py-2.5">
        <h2 id={headingId} className="text-sm font-semibold">
          {docLabel}
        </h2>
        <FlowDialog flow={flow} positions={positions} />
      </div>
      <ol aria-label={`Langkah ${docLabel}`} className="grid gap-0 px-4 py-3">
        {flow.steps.map((step, index) => (
          <li key={`${String(index)}-${step.label}`} className="relative flex gap-3 pb-4 last:pb-0">
            {index < flow.steps.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-7 bottom-0 left-3.5 w-px bg-(--line-strong)"
              />
            ) : null}
            <span className="z-10 grid size-7 shrink-0 place-items-center rounded-full border border-primary-200 bg-primary-50 text-xs font-semibold text-primary-800 tabular-nums dark:border-primary-800 dark:bg-primary-950 dark:text-primary-100">
              {index + 1}
            </span>
            <span className="grid min-w-0 gap-0.5 pt-0.5">
              <span className="text-[0.8125rem] font-semibold">{step.label}</span>
              <span className="text-xs text-muted-foreground">
                {APPROVAL_STEP_KIND_LABEL[step.kind]}
                {step.minAmount !== null ? `, mulai ${formatRupiah(step.minAmount)}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="border-t border-(--line-soft) px-4 py-2.5 text-xs text-muted-foreground">
        Batas waktu {flow.escalateHours} jam, pengingat {flow.reminderHours} jam. Lewat batas, naik
        ke atasan.
      </p>
    </section>
  );
}
