"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Building03Icon,
  Cancel01Icon,
  Crown02Icon,
  Exchange01Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { assignHolderAction, endHolderAction, setDelegateAction } from "../actions";
import {
  assignHolderSchema,
  delegateSchema,
  type AssignHolderInput,
  type DelegateInput,
} from "../schemas";
import type {
  OrgChart as OrgChartData,
  OrgDepartment,
  OrgHolder,
  OrgPerson,
  OrgPosition,
} from "../types";
import {
  coverageFor,
  delegateOptions,
  departmentTree,
  filledCount,
  LEVEL_LABEL,
  type TreeRow,
} from "../utils";

function AssignDialog({
  position,
  employees,
}: {
  position: OrgPosition;
  employees: readonly OrgPerson[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<AssignHolderInput>({
    resolver: zodResolver(assignHolderSchema),
    defaultValues: { positionId: position.id },
  });
  const { execute, isExecuting, result, reset } = useAction(assignHolderAction, {
    onSuccess() {
      toast.success("Pemegang jabatan tersimpan.");
      setOpen(false);
      form.reset({ positionId: position.id });
      router.refresh();
    },
  });
  const choices = employees.filter(
    (person) => !position.holders.some((holder) => holder.person.id === person.id),
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
      title={`Pasang ${position.title}`}
      icon={UserAdd01Icon}
      busy={isExecuting}
      trigger={
        <button
          type="button"
          aria-label={`Pasang ${position.title}`}
          title="Pasang pemegang"
          className="hit-44 grid size-8 place-items-center rounded-lg border border-(--line-strong) bg-card text-muted-foreground transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800 dark:hover:bg-primary-950 dark:hover:text-primary-100"
        >
          <Icon icon={UserAdd01Icon} size={16} />
        </button>
      }
    >
      <form
        noValidate
        aria-label={`Pemegang ${position.title}`}
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="userId"
          render={({ field, fieldState }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`pemegang-${position.code}`}>Karyawan</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`pemegang-${position.code}`}
                  className="h-11 w-full rounded-md px-3"
                  aria-invalid={fieldState.error ? true : undefined}
                >
                  <SelectValue placeholder="Pilih karyawan" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {choices.map((person) => (
                    <SelectItem key={person.id} value={person.id} className="min-h-10">
                      {person.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldState.error ? (
                <p className="text-sm text-destructive">{fieldState.error.message}</p>
              ) : null}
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
          saveLabel="Pasang"
        />
      </form>
    </FormDialog>
  );
}

function EndHolderButton({ holder, position }: { holder: OrgHolder; position: OrgPosition }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result } = useAction(endHolderAction, {
    onSuccess() {
      toast.success("Pemegang jabatan dilepas.");
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={`Lepas ${holder.person.name} dari ${position.title}?`}
      description="Tugas jabatan ini pindah ke atasan terdekat sampai ada pemegang baru."
      confirmLabel="Ya, lepas"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ holderId: holder.id });
      }}
      trigger={
        <button
          type="button"
          aria-label={`Lepas ${holder.person.name} dari ${position.title}`}
          className="hit-44 grid size-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-danger-100 hover:text-danger-700"
        >
          <Icon icon={Cancel01Icon} size={14} />
        </button>
      }
    />
  );
}

function DelegateDialog({
  position,
  positions,
}: {
  position: OrgPosition;
  positions: readonly OrgPosition[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<DelegateInput>({
    resolver: zodResolver(delegateSchema),
    defaultValues: { positionId: position.id, delegateToId: position.delegateToId ?? "atasan" },
  });
  const { execute, isExecuting, result, reset } = useAction(setDelegateAction, {
    onSuccess() {
      toast.success("Pelimpahan tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
      title={`Pelimpahan ${position.title}`}
      description="Saat jabatan ini kosong, tugasnya dipegang jabatan yang dipilih."
      icon={Exchange01Icon}
      busy={isExecuting}
      trigger={
        <button
          type="button"
          aria-label={`Pelimpahan ${position.title}`}
          title="Pelimpahan saat kosong"
          className="hit-44 grid size-8 place-items-center rounded-lg border border-(--line-strong) bg-card text-muted-foreground transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800 dark:hover:bg-primary-950 dark:hover:text-primary-100"
        >
          <Icon icon={Exchange01Icon} size={16} />
        </button>
      }
    >
      <form
        noValidate
        aria-label={`Pelimpahan tugas ${position.title}`}
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="delegateToId"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`limpah-${position.code}`}>Dipegang oleh</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`limpah-${position.code}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="atasan" className="min-h-10">
                    Atasan langsung
                  </SelectItem>
                  {delegateOptions(position, positions).map((item) => (
                    <SelectItem key={item.id} value={item.id} className="min-h-10">
                      {item.title}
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

const VISIBLE_HOLDERS = 5;

function HolderChip({ holder, position }: { holder: OrgHolder; position: OrgPosition }) {
  return (
    <li className="inline-flex max-w-full items-center gap-1 rounded-full border border-(--line-strong) bg-card py-0.5 pr-1 pl-2.5 text-xs">
      <span className="truncate">{holder.person.name}</span>
      <EndHolderButton holder={holder} position={position} />
    </li>
  );
}

function PositionRow({ row, chart }: { row: TreeRow; chart: OrgChartData }) {
  const { position, depth, outsideParent } = row;
  const vacant = position.holders.length === 0;
  const coverage = vacant ? coverageFor(position, chart.positions, chart.owners) : null;
  const delegate = position.delegateToId
    ? chart.positions.find((item) => item.id === position.delegateToId)
    : undefined;
  const shown = position.holders.slice(0, VISIBLE_HOLDERS);
  const rest = position.holders.slice(VISIBLE_HOLDERS);
  return (
    <li
      aria-label={position.title}
      className="relative py-2.5 pr-3"
      style={{ paddingLeft: `${String(0.875 + depth * 1.25)}rem` }}
    >
      {depth > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-px bg-(--line-strong)"
          style={{ left: `${String(0.5 + depth * 1.25)}rem` }}
        />
      ) : null}
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            vacant ? "bg-warning-500" : "bg-primary-600",
          )}
        />
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[0.8125rem] leading-5 font-semibold">{position.title}</p>
            <span className="text-[0.6875rem] text-muted-foreground">
              {LEVEL_LABEL[position.level] ?? "Staf"}
            </span>
            {vacant ? (
              <span className="rounded-full bg-warning-100 px-2 py-0.5 text-[0.625rem] font-semibold text-warning-800 dark:bg-warning-950 dark:text-warning-200">
                Kosong
              </span>
            ) : null}
          </div>
          {vacant ? (
            <p className="text-xs text-muted-foreground">
              Tugas dipegang{" "}
              {coverage?.people.map((person) => person.name).join(", ") || "Direktur Utama"}
              {coverage?.via ? ` (${coverage.via.title})` : " (Direktur Utama)"}
            </p>
          ) : (
            <div className="grid gap-1">
              <ul aria-label={`Pemegang ${position.title}`} className="flex flex-wrap gap-1.5">
                {shown.map((holder) => (
                  <HolderChip key={holder.id} holder={holder} position={position} />
                ))}
              </ul>
              {rest.length > 0 ? (
                <details className="group">
                  <summary className="w-fit cursor-pointer list-none text-xs font-semibold text-primary hover:underline">
                    {`${String(rest.length)} pemegang lain`}
                  </summary>
                  <ul
                    aria-label={`Pemegang lain ${position.title}`}
                    className="mt-1.5 flex flex-wrap gap-1.5"
                  >
                    {rest.map((holder) => (
                      <HolderChip key={holder.id} holder={holder} position={position} />
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          )}
          {outsideParent || delegate ? (
            <p className="text-[0.6875rem] text-subtle-foreground">
              {outsideParent ? `Atasan: ${outsideParent.title}` : ""}
              {outsideParent && delegate ? ". " : ""}
              {delegate ? `Pelimpahan saat kosong: ${delegate.title}` : ""}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-1.5">
          <AssignDialog position={position} employees={chart.employees} />
          {position.parentId ? (
            <DelegateDialog position={position} positions={chart.positions} />
          ) : null}
        </div>
      </div>
    </li>
  );
}

function DepartmentCard({
  department,
  chart,
  lead = false,
}: {
  department: OrgDepartment;
  chart: OrgChartData;
  lead?: boolean;
}) {
  const rows = departmentTree(department.id, chart.positions);
  if (rows.length === 0) return null;
  const members = rows.map((row) => row.position);
  const filled = filledCount(members);
  const headingId = `dept-${department.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "overflow-hidden rounded-xl border bg-card",
        lead ? "border-primary-300 dark:border-primary-800" : "border-(--line-strong)",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2.5 border-b px-3.5 py-2.5",
          lead
            ? "border-primary-200 bg-primary-50 dark:border-primary-900 dark:bg-primary-950"
            : "border-(--line-strong) bg-(--band-soft)",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg",
            lead
              ? "bg-primary-700 text-white"
              : "border border-(--line-strong) bg-card text-primary-700 dark:text-primary-200",
          )}
        >
          <Icon icon={lead ? Crown02Icon : Building03Icon} size={16} />
        </span>
        <h2 id={headingId} className="min-w-0 flex-1 truncate text-sm font-semibold">
          {department.name}
        </h2>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums",
            filled === members.length
              ? "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200"
              : "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
          )}
        >
          {`${String(filled)} dari ${String(members.length)} terisi`}
        </span>
      </div>
      <ul className="divide-y divide-(--line-soft)">
        {rows.map((row) => (
          <PositionRow key={row.position.id} row={row} chart={chart} />
        ))}
      </ul>
    </section>
  );
}

export function OrgChart({ chart }: { chart: OrgChartData }) {
  const top = chart.positions.find((position) => position.parentId === null);
  const [lead, ...others] = [
    ...chart.departments.filter((department) => department.id === top?.departmentId),
    ...chart.departments.filter((department) => department.id !== top?.departmentId),
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {lead ? <DepartmentCard department={lead} chart={chart} lead /> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        {others.map((department) => (
          <DepartmentCard key={department.id} department={department} chart={chart} />
        ))}
      </div>
    </div>
  );
}
