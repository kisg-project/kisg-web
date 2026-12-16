"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  Invoice03Icon,
  PencilEdit01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { ExportButtons } from "@/components/shared/export-buttons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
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
import { LEAD_SOURCE_LABEL, LEAD_SOURCES } from "@/config/crm";
import { formatRupiah } from "@/lib/format";
import { deleteSpendAction, exportCrmReportAction, saveSpendAction } from "./actions";
import type { MarketingSpend } from "./queries";
import { spendSchema, type SpendInput, type SpendValues } from "./schemas";
import { monthLabel, PERIOD_PRESETS, spendTitle } from "./utils";

const ALL = "semua";

function Choice({
  id,
  label,
  value,
  onChange,
  disabled,
  error,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          className="h-11 w-full rounded-md px-3"
          aria-invalid={error ? true : undefined}
        >
          <SelectValue placeholder="Pilih" />
        </SelectTrigger>
        <SelectContent position="popper">{children}</SelectContent>
      </Select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function ReportFilter({
  basePath,
  period,
  projectId,
  projects,
  months,
}: {
  basePath: string;
  period: string;
  projectId: string | null;
  projects: readonly { id: string; name: string }[];
  months: readonly string[];
}) {
  const router = useRouter();
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const go = (nextPeriod: string, nextProject: string | null) => {
    const params = new URLSearchParams();
    if (nextPeriod !== "bulan-ini") params.set("periode", nextPeriod);
    if (nextProject) params.set("proyek", nextProject);
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${basePath}?${query}` : basePath);
    });
  };
  return (
    <form
      aria-label="Filter laporan"
      aria-busy={pending}
      className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <Choice
        id={`${uid}-periode`}
        label="Periode"
        value={period}
        disabled={pending}
        onChange={(value) => {
          go(value, projectId);
        }}
      >
        {PERIOD_PRESETS.map(([key, label]) => (
          <SelectItem key={key} value={key} className="min-h-10">
            {label}
          </SelectItem>
        ))}
        {months.map((month) => (
          <SelectItem key={month} value={month} className="min-h-10">
            {monthLabel(month)}
          </SelectItem>
        ))}
      </Choice>
      <Choice
        id={`${uid}-proyek`}
        label="Proyek"
        value={projectId ?? ALL}
        disabled={pending}
        onChange={(value) => {
          go(period, value === ALL ? null : value);
        }}
      >
        <SelectItem value={ALL} className="min-h-10">
          Semua proyek
        </SelectItem>
        {projects.map((item) => (
          <SelectItem key={item.id} value={item.id} className="min-h-10">
            {item.name}
          </SelectItem>
        ))}
      </Choice>
    </form>
  );
}

export function SpendDialog({
  spend,
  projects,
  months,
}: {
  spend?: MarketingSpend;
  projects: readonly { id: string; name: string }[];
  months: readonly string[];
}) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const blank = (): SpendInput => ({
    id: spend?.id,
    month: spend?.month ?? months[0] ?? "",
    projectId: spend?.projectId ?? null,
    source: spend?.source ?? null,
    amount: spend?.amount ?? Number.NaN,
    note: spend?.note ?? "",
  });
  const form = useForm<SpendInput, unknown, SpendValues>({
    resolver: zodResolver(spendSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveSpendAction, {
    onSuccess() {
      setOpen(false);
      toast.success(spend ? "Biaya pemasaran diperbarui." : "Biaya pemasaran dicatat.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = spend ? `Ubah biaya ${spendTitle(spend)}` : "Catat biaya pemasaran";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(blank());
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Dipakai untuk biaya per lead dan biaya per pembeli."
      icon={spend ? PencilEdit01Icon : Invoice03Icon}
      busy={isExecuting}
      trigger={
        spend ? (
          <Button type="button" size="sm" variant="ghost" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PlusSignIcon} size={18} />
            Catat biaya
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Biaya pemasaran"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="month"
            render={({ field, fieldState }) => (
              <Choice
                id={`${uid}-bulan`}
                label="Bulan"
                value={field.value}
                disabled={Boolean(spend)}
                error={fieldState.error?.message}
                onChange={field.onChange}
              >
                {months.map((month) => (
                  <SelectItem key={month} value={month} className="min-h-10">
                    {monthLabel(month)}
                  </SelectItem>
                ))}
              </Choice>
            )}
          />
          <Controller
            control={form.control}
            name="projectId"
            render={({ field }) => (
              <Choice
                id={`${uid}-proyek`}
                label="Proyek"
                value={field.value ?? ALL}
                disabled={Boolean(spend)}
                onChange={(value) => {
                  field.onChange(value === ALL ? null : value);
                }}
              >
                <SelectItem value={ALL} className="min-h-10">
                  Semua proyek
                </SelectItem>
                {projects.map((item) => (
                  <SelectItem key={item.id} value={item.id} className="min-h-10">
                    {item.name}
                  </SelectItem>
                ))}
              </Choice>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="source"
          render={({ field }) => (
            <Choice
              id={`${uid}-sumber`}
              label="Sumber lead"
              value={field.value ?? ALL}
              disabled={Boolean(spend)}
              onChange={(value) => {
                field.onChange(value === ALL ? null : value);
              }}
            >
              <SelectItem value={ALL} className="min-h-10">
                Umum (semua sumber)
              </SelectItem>
              {LEAD_SOURCES.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {LEAD_SOURCE_LABEL[item]}
                </SelectItem>
              ))}
            </Choice>
          )}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${uid}-jumlah`}>Jumlah biaya</Label>
              <NumberInput
                id={`${uid}-jumlah`}
                prefix="Rp"
                inputMode="numeric"
                aria-invalid={errors.amount ? true : undefined}
                value={typeof field.value === "number" ? field.value : Number.NaN}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
              {errors.amount ? (
                <p className="text-sm text-destructive">{errors.amount.message}</p>
              ) : null}
            </div>
          )}
        />
        <TextField
          label="Catatan (opsional)"
          error={errors.note?.message}
          {...form.register("note")}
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
          saveLabel="Simpan biaya"
        />
      </form>
    </FormDialog>
  );
}

export function DeleteSpendButton({ spend }: { spend: MarketingSpend }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const label = spendTitle(spend);
  const { execute, isExecuting, result, reset } = useAction(deleteSpendAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Biaya pemasaran dihapus.");
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      tone="danger"
      title={`Hapus biaya ${label}?`}
      description={`${formatRupiah(spend.amount)} tidak lagi dihitung di laporan.`}
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ spendId: spend.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="ghost" aria-label={`Hapus biaya ${label}`}>
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      }
    />
  );
}

export function ReportExport({ period, projectId }: { period: string; projectId: string | null }) {
  const { executeAsync } = useAction(exportCrmReportAction);
  return (
    <ExportButtons
      label="laporan CRM"
      onExport={async (format) => {
        const result = await executeAsync({ format, period, projectId });
        if (result.serverError) toast.error(result.serverError);
        return result.data;
      }}
    />
  );
}
