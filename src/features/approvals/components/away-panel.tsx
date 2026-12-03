"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Add01Icon,
  Airplane01Icon,
  Delete02Icon,
  UserSwitchIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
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
import { formatDateWIB } from "@/lib/format";
import { addAwayAction, removeAwayAction } from "../actions/chain";
import type { AwayOverview, AwayPeriod } from "../queries/chain";
import { awaySchema, type AwayInput } from "../schemas/chain";

export interface AwayPerson {
  id: string;
  name: string;
}

const range = (period: AwayPeriod) =>
  period.startsOn === period.endsOn
    ? formatDateWIB(period.startsOn)
    : `${formatDateWIB(period.startsOn)} sampai ${formatDateWIB(period.endsOn)}`;

function AddAwayDialog({ people, today }: { people: readonly AwayPerson[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const defaults: AwayInput = { startsOn: today, endsOn: today, delegateId: "tanpa" };
  const form = useForm<AwayInput>({ resolver: zodResolver(awaySchema), defaultValues: defaults });
  const { execute, isExecuting, result, reset } = useAction(addAwayAction, {
    onSuccess() {
      toast.success("Jadwal tidak di kantor tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults);
        else reset();
      }}
      title="Tidak di kantor"
      description="Persetujuan untuk Anda dialihkan selama tanggal ini."
      icon={Airplane01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Add01Icon} size={16} />
          Tambah jadwal
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Jadwal tidak di kantor"
        className="grid gap-4 pt-1"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Mulai"
            type="date"
            min={today}
            error={errors.startsOn?.message}
            {...form.register("startsOn")}
          />
          <TextField
            label="Sampai"
            type="date"
            min={today}
            error={errors.endsOn?.message}
            {...form.register("endsOn")}
          />
        </div>
        <Controller
          control={form.control}
          name="delegateId"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="pengganti">Pengganti</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="pengganti" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="tanpa" className="min-h-10">
                    Tanpa pengganti (naik ke atasan)
                  </SelectItem>
                  {people.map((person) => (
                    <SelectItem key={person.id} value={person.id} className="min-h-10">
                      {person.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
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

function RemoveAwayButton({ period }: { period: AwayPeriod }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result } = useAction(removeAwayAction, {
    onSuccess() {
      toast.success("Jadwal tidak di kantor dihapus.");
      setOpen(false);
      router.refresh();
    },
  });
  const label = range(period);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Hapus jadwal tidak di kantor?"
      description={`Persetujuan ${label} kembali masuk ke Anda.`}
      confirmLabel="Ya, hapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: period.id });
      }}
      trigger={
        <button
          type="button"
          aria-label={`Hapus jadwal ${label}`}
          className="hit-44 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-danger-50 hover:text-danger-700"
        >
          <Icon icon={Delete02Icon} size={16} />
        </button>
      }
    />
  );
}

export function AwayPanel({
  away,
  people,
  today,
}: {
  away: AwayOverview;
  people: readonly AwayPerson[];
  today: string;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="akun-tidak-di-kantor" className="text-sm font-semibold">
          Tidak di kantor
        </h2>
        <AddAwayDialog people={people} today={today} />
      </div>
      {away.mine.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Persetujuan untuk Anda masuk langsung ke Anda.
        </p>
      ) : (
        <ul aria-label="Jadwal tidak di kantor" className="grid gap-2">
          {away.mine.map((period) => (
            <li
              key={period.id}
              className="flex items-center gap-3 rounded-lg border border-(--line-strong) bg-(--band-soft) py-2 pr-2 pl-3"
            >
              <Icon icon={Airplane01Icon} className="size-4 shrink-0 text-primary" />
              <span className="grid min-w-0 flex-1 text-xs">
                <span className="font-semibold tabular-nums">{range(period)}</span>
                <span className="text-muted-foreground">
                  {period.delegateName ? `Diganti ${period.delegateName}` : "Naik ke atasan"}
                </span>
              </span>
              <RemoveAwayButton period={period} />
            </li>
          ))}
        </ul>
      )}
      {away.covering.length > 0 ? (
        <ul aria-label="Anda menggantikan" className="grid gap-2">
          {away.covering.map((period) => (
            <li
              key={period.id}
              className="flex items-center gap-3 rounded-lg border border-dashed border-(--line-strong) px-3 py-2 text-xs"
            >
              <Icon icon={UserSwitchIcon} className="size-4 shrink-0 text-primary" />
              <span>
                Menggantikan <span className="font-semibold">{period.personName}</span>,{" "}
                {range(period)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
