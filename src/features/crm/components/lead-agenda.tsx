"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Location01Icon,
  PlusSignIcon,
  Task01Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  APPOINTMENT_KIND_LABEL,
  APPOINTMENT_KINDS,
  APPOINTMENT_OUTCOMES,
  APPOINTMENT_STATUS_LABEL,
} from "@/config/crm";
import { formatDateTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  completeAppointmentAction,
  completeLeadTaskAction,
  createAppointmentAction,
  createLeadTaskAction,
} from "../actions";
import {
  appointmentOutcomeSchema,
  appointmentSchema,
  leadTaskSchema,
  type AppointmentInput,
  type AppointmentOutcomeInput,
  type LeadTaskInput,
} from "../schemas";
import type { LeadAppointment, LeadTask } from "../types";
import { FieldError, SelectField, ServerError } from "./lead-dialogs";

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";

function AppointmentDialog({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): AppointmentInput => ({
    leadId,
    kind: "survei",
    date: todayWib(),
    time: "10:00",
    location: "",
    note: "",
    clientId: crypto.randomUUID(),
  });
  const form = useForm<AppointmentInput>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: { ...blank(), clientId: PLACEHOLDER_ID },
  });
  const { execute, result, isExecuting, reset } = useAction(createAppointmentAction, {
    onSuccess() {
      toast.success("Jadwal tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank());
        setOpen(next);
      }}
      title="Jadwalkan survei atau janji temu"
      icon={Calendar03Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Calendar03Icon} size={18} />
          Jadwalkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Jadwal lead"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="kind"
          render={({ field, fieldState }) => (
            <SelectField
              id="jadwal-jenis"
              label="Jenis"
              value={field.value}
              onChange={field.onChange}
              placeholder="Pilih"
              error={fieldState.error?.message}
            >
              {APPOINTMENT_KINDS.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {APPOINTMENT_KIND_LABEL[item]}
                </SelectItem>
              ))}
            </SelectField>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal"
            type="date"
            error={form.formState.errors.date?.message}
            {...form.register("date")}
          />
          <TextField
            label="Jam"
            type="time"
            error={form.formState.errors.time?.message}
            {...form.register("time")}
          />
        </div>
        <TextField
          label="Lokasi (opsional)"
          error={form.formState.errors.location?.message}
          {...form.register("location")}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="jadwal-catatan">Catatan (opsional)</Label>
          <Textarea id="jadwal-catatan" rows={2} {...form.register("note")} />
          <FieldError message={form.formState.errors.note?.message} />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan jadwal" />
      </form>
    </FormDialog>
  );
}

function OutcomeDialog({ appointment }: { appointment: LeadAppointment }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<AppointmentOutcomeInput>({
    resolver: zodResolver(appointmentOutcomeSchema),
    defaultValues: { id: appointment.id, status: "selesai", outcome: "" },
  });
  const status = useWatch({ control: form.control, name: "status" });
  const { execute, result, isExecuting, reset } = useAction(completeAppointmentAction, {
    onSuccess() {
      toast.success("Hasil jadwal tercatat.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const label = APPOINTMENT_KIND_LABEL[appointment.kind];
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset({ id: appointment.id, status: "selesai", outcome: "" });
        setOpen(next);
      }}
      title={`Hasil ${label.toLowerCase()}`}
      description={formatDateTimeWIB(appointment.startsAt)}
      icon={CheckmarkCircle02Icon}
      busy={isExecuting}
      trigger={
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Catat hasil ${label.toLowerCase()}`}
        >
          Catat hasil
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Hasil jadwal"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="status"
          render={({ field, fieldState }) => (
            <SelectField
              id="hasil-status"
              label="Hasil"
              value={field.value}
              onChange={field.onChange}
              placeholder="Pilih"
              error={fieldState.error?.message}
            >
              {APPOINTMENT_OUTCOMES.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {APPOINTMENT_STATUS_LABEL[item]}
                </SelectItem>
              ))}
            </SelectField>
          )}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="hasil-catatan">
            {status === "selesai" ? "Hasil dan tindak lanjut" : "Keterangan (opsional)"}
          </Label>
          <Textarea id="hasil-catatan" rows={3} {...form.register("outcome")} />
          <FieldError message={form.formState.errors.outcome?.message} />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan hasil" />
      </form>
    </FormDialog>
  );
}

function TaskDialog({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): LeadTaskInput => ({
    leadId,
    title: "",
    date: todayWib(),
    time: "16:00",
    clientId: crypto.randomUUID(),
  });
  const form = useForm<LeadTaskInput>({
    resolver: zodResolver(leadTaskSchema),
    defaultValues: { ...blank(), clientId: PLACEHOLDER_ID },
  });
  const { execute, result, isExecuting, reset } = useAction(createLeadTaskAction, {
    onSuccess() {
      toast.success("Tugas tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank());
        setOpen(next);
      }}
      title="Tambah tugas follow-up"
      icon={Task01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={PlusSignIcon} size={18} />
          Tugas
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Tugas lead"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <TextField
          label="Tugas"
          placeholder="Contoh: kirim simulasi KPR"
          error={form.formState.errors.title?.message}
          {...form.register("title")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal tenggat"
            type="date"
            error={form.formState.errors.date?.message}
            {...form.register("date")}
          />
          <TextField
            label="Jam tenggat"
            type="time"
            error={form.formState.errors.time?.message}
            {...form.register("time")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan tugas" />
      </form>
    </FormDialog>
  );
}

function TaskDoneButton({ task }: { task: LeadTask }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(completeLeadTaskAction, {
    onSuccess() {
      toast.success("Tugas selesai.");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Tugas gagal ditandai selesai.");
    },
  });
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={isExecuting}
      aria-label={`Tandai selesai: ${task.title}`}
      onClick={() => {
        execute({ id: task.id });
      }}
    >
      <Icon icon={CheckmarkCircle02Icon} size={16} />
      Selesai
    </Button>
  );
}

const STATUS_TONE: Record<LeadAppointment["status"], string> = {
  terjadwal: "bg-info-100 text-info-800",
  selesai: "bg-success-100 text-success-800",
  tidak_datang: "bg-warning-100 text-warning-800",
  batal: "bg-neutral-100 text-neutral-700",
};

export function LeadAgenda({
  leadId,
  appointments,
  tasks,
}: {
  leadId: string;
  appointments: readonly LeadAppointment[];
  tasks: readonly LeadTask[];
}) {
  const open = tasks.filter((task) => !task.doneAt);
  const done = tasks.filter((task) => task.doneAt);
  return (
    <section
      aria-labelledby="lead-agenda"
      className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lead-agenda" className="text-sm font-semibold">
          Jadwal dan tugas
        </h2>
        <div className="flex flex-wrap gap-2">
          <AppointmentDialog leadId={leadId} />
          <TaskDialog leadId={leadId} />
        </div>
      </div>
      {appointments.length === 0 && tasks.length === 0 ? (
        <EmptyState
          title="Belum ada jadwal atau tugas"
          description="Jadwalkan survei atau tambah tugas follow-up."
        />
      ) : (
        <ul aria-label="Jadwal dan tugas lead" className="grid gap-2">
          {appointments.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-(--line-soft) p-3"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <Icon icon={Calendar03Icon} className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-[0.8125rem]">
                <span className="block font-semibold">
                  {APPOINTMENT_KIND_LABEL[item.kind]}, {formatDateTimeWIB(item.startsAt)}
                </span>
                {item.location ? (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Icon icon={Location01Icon} className="size-3.5" />
                    {item.location}
                  </span>
                ) : null}
                {item.outcome ? (
                  <span className="block text-xs text-muted-foreground">{item.outcome}</span>
                ) : null}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                  STATUS_TONE[item.status],
                )}
              >
                {APPOINTMENT_STATUS_LABEL[item.status]}
              </span>
              {item.status === "terjadwal" ? <OutcomeDialog appointment={item} /> : null}
            </li>
          ))}
          {[...open, ...done].map((task) => (
            <li
              key={task.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-(--line-soft) p-3"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning-100 text-warning-800">
                <Icon icon={Task01Icon} className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-[0.8125rem]">
                <span
                  className={cn(
                    "block font-semibold",
                    task.doneAt && "text-muted-foreground line-through",
                  )}
                >
                  {task.title}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Tenggat {formatDateTimeWIB(task.dueAt)}
                </span>
              </span>
              {task.doneAt ? (
                <span className="shrink-0 rounded-full bg-success-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-success-800">
                  Selesai
                </span>
              ) : (
                <TaskDoneButton task={task} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
