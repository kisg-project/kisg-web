"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { Settings02Icon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DISTRIBUTION_STATUS_LABEL, LEAD_WEIGHTS, type DistributionStatus } from "@/config/crm";
import { formatDateWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { setAvailabilityAction, setDistributionAction } from "../actions";
import { distributionSchema, type DistributionInput } from "../schemas";
import type { DistributionRow } from "../types";

const STATUS_TONE: Record<DistributionStatus, string> = {
  bertugas: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
  belum_clock_in: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  sudah_pulang: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  kuota_penuh: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
  tidak_menerima: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
  tidak_di_kantor: "bg-info-50 text-info-800 dark:bg-info-950 dark:text-info-200",
};

function Toggle({
  id,
  checked,
  onChange,
  disabled,
  label,
}: {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        onChange(!checked);
      }}
      className={cn(
        "hit-44 relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 disabled:opacity-50",
        checked
          ? "border-primary-700 bg-primary-600"
          : "border-(--line-strong) bg-neutral-200 dark:bg-neutral-700",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute size-4.5 rounded-full bg-white shadow-sm transition-transform duration-150",
          checked ? "translate-x-5.5" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function DistributionDialog({ row }: { row: DistributionRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const defaults = (): DistributionInput => ({
    userId: row.id,
    acceptsLeads: row.acceptsLeads,
    weight: row.weight,
    dailyQuota: row.dailyQuota,
  });
  const form = useForm<DistributionInput>({
    resolver: zodResolver(distributionSchema),
    defaultValues: defaults(),
  });
  const { execute, isExecuting, result, reset } = useAction(setDistributionAction, {
    onSuccess() {
      toast.success("Pembagian lead tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults());
        else reset();
      }}
      title={`Atur ${row.name}`}
      description="Bobot 2 menerima lead dua kali lebih banyak dari bobot 1."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <button
          type="button"
          aria-label={`Atur pembagian ${row.name}`}
          className="hit-44 grid size-8 shrink-0 place-items-center rounded-lg border border-(--line-strong) bg-card text-muted-foreground transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800"
        >
          <Icon icon={Settings02Icon} size={16} />
        </button>
      }
    >
      <form
        noValidate
        aria-label={`Pembagian lead ${row.name}`}
        className="grid gap-4 pt-1"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="acceptsLeads"
          render={({ field }) => (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-(--line-strong) px-3 py-2.5">
              <Label htmlFor="terima-lead">Menerima lead baru</Label>
              <Toggle id="terima-lead" checked={field.value} onChange={field.onChange} />
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="weight"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="bobot-lead">Bobot</Label>
              <Select
                value={String(field.value)}
                onValueChange={(value) => {
                  field.onChange(Number(value));
                }}
              >
                <SelectTrigger id="bobot-lead" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {LEAD_WEIGHTS.map((weight) => (
                    <SelectItem key={weight} value={String(weight)} className="min-h-10">
                      {`Bobot ${String(weight)}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <TextField
          label="Kuota per hari"
          inputMode="numeric"
          hint="Kosongkan kalau tanpa batas."
          error={form.formState.errors.dailyQuota?.message}
          {...form.register("dailyQuota", {
            setValueAs: (value: string | number | null) =>
              value === "" || value === null ? null : Number(value),
          })}
        />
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

export function DistributionList({ rows }: { rows: readonly DistributionRow[] }) {
  return (
    <ul
      aria-label="Marketing"
      className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
    >
      {rows.map((row) => (
        <li key={row.id} aria-label={row.name} className="flex items-center gap-3 px-4 py-3">
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="truncate text-[0.8125rem] font-semibold">{row.name}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                  STATUS_TONE[row.status],
                )}
              >
                {row.status === "tidak_di_kantor" && row.awayUntil
                  ? `Tidak di kantor sampai ${formatDateWIB(row.awayUntil)}`
                  : DISTRIBUTION_STATUS_LABEL[row.status]}
              </span>
              <span className="tabular-nums">
                {row.dailyQuota === null
                  ? `${String(row.todayCount)} lead hari ini`
                  : `${String(row.todayCount)} dari ${String(row.dailyQuota)} lead hari ini`}
              </span>
              <span className="tabular-nums">{`Bobot ${String(row.weight)}`}</span>
            </div>
          </div>
          <DistributionDialog row={row} />
        </li>
      ))}
    </ul>
  );
}

export function AvailabilitySwitch({ acceptsLeads }: { acceptsLeads: boolean }) {
  const router = useRouter();
  const [checked, setChecked] = useState(acceptsLeads);
  const { execute, isExecuting } = useAction(setAvailabilityAction, {
    onSuccess({ data }) {
      toast.success(
        data.acceptsLeads ? "Anda kembali menerima lead baru." : "Lead baru tidak dibagi ke Anda.",
      );
      router.refresh();
    },
    onError() {
      setChecked((value) => !value);
      toast.error("Status gagal disimpan. Coba lagi.");
    },
  });
  return (
    <div className="flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card pr-1.5 pl-3">
      <span aria-hidden="true" className="text-xs font-medium">
        Terima lead baru
      </span>
      <Toggle
        checked={checked}
        disabled={isExecuting}
        label="Terima lead baru"
        onChange={(next) => {
          setChecked(next);
          execute({ acceptsLeads: next });
        }}
      />
    </div>
  );
}
