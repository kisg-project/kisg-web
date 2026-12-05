"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Clock01Icon,
  Home04Icon,
  LockIcon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
  SquareUnlock02Icon,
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
import { Textarea } from "@/components/ui/textarea";
import { UNIT_POSITION_LABEL, UNIT_POSITIONS } from "@/config/units";
import {
  holdUnitAction,
  releaseHoldAction,
  saveUnitAction,
  saveUnitSettingsAction,
} from "../actions";
import {
  holdUnitSchema,
  unitSchema,
  unitSettingsSchema,
  type HoldUnitInput,
  type UnitInput,
  type UnitSettingsInput,
} from "../schemas";
import type { StockUnit } from "../queries";

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function SelectField({
  id,
  label,
  value,
  onChange,
  error,
  children,
}: {
  id: string;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="h-11 w-full rounded-md px-3"
          aria-invalid={error ? true : undefined}
        >
          <SelectValue placeholder="Pilih" />
        </SelectTrigger>
        <SelectContent position="popper">{children}</SelectContent>
      </Select>
      <FieldError message={error} />
    </div>
  );
}

export function UnitDialog({
  unit,
  projects,
  types,
}: {
  unit?: StockUnit;
  projects: readonly { id: string; name: string }[];
  types: readonly { id: string; projectId: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): UnitInput => ({
    id: unit?.id,
    projectId: unit?.projectId ?? projects[0]?.id ?? "",
    unitTypeId: unit?.unitTypeId ?? null,
    cluster: unit?.cluster ?? "",
    block: unit?.block ?? "",
    number: unit?.number ?? "",
    landArea: unit?.landArea ?? "",
    buildingArea: unit?.buildingArea ?? "",
    excessLandArea: unit?.excessLandArea ?? 0,
    position: unit?.position ?? "standar",
    facing: unit?.facing ?? "",
    price: unit?.price ?? "",
  });
  const form = useForm<UnitInput>({ resolver: zodResolver(unitSchema), defaultValues: blank() });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const { execute, result, isExecuting, reset } = useAction(saveUnitAction, {
    onSuccess() {
      toast.success(unit ? "Unit diperbarui." : "Unit ditambahkan.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const title = unit ? `Ubah unit ${unit.code}` : "Tambah unit";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank());
        setOpen(next);
      }}
      title={title}
      icon={unit ? PencilEdit01Icon : Home04Icon}
      busy={isExecuting}
      trigger={
        unit ? (
          <Button type="button" size="sm" variant="ghost" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={18} />
            Tambah unit
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Data unit"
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
            name="projectId"
            render={({ field, fieldState }) => (
              <SelectField
                id="unit-proyek"
                label="Proyek"
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  form.setValue("unitTypeId", null);
                }}
                error={fieldState.error?.message}
              >
                {projects.map((item) => (
                  <SelectItem key={item.id} value={item.id} className="min-h-10">
                    {item.name}
                  </SelectItem>
                ))}
              </SelectField>
            )}
          />
          <Controller
            control={form.control}
            name="unitTypeId"
            render={({ field, fieldState }) => (
              <SelectField
                id="unit-tipe"
                label="Tipe"
                value={field.value ?? undefined}
                onChange={field.onChange}
                error={fieldState.error?.message}
              >
                {types
                  .filter((item) => item.projectId === projectId)
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id} className="min-h-10">
                      {item.name}
                    </SelectItem>
                  ))}
              </SelectField>
            )}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Cluster (opsional)"
            error={form.formState.errors.cluster?.message}
            {...form.register("cluster")}
          />
          <TextField
            label="Blok"
            error={form.formState.errors.block?.message}
            {...form.register("block")}
          />
          <TextField
            label="Nomor"
            error={form.formState.errors.number?.message}
            {...form.register("number")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Luas tanah (m2)"
            inputMode="decimal"
            error={form.formState.errors.landArea?.message}
            {...form.register("landArea")}
          />
          <TextField
            label="Luas bangunan (m2)"
            inputMode="decimal"
            error={form.formState.errors.buildingArea?.message}
            {...form.register("buildingArea")}
          />
          <TextField
            label="Kelebihan tanah (m2)"
            inputMode="decimal"
            error={form.formState.errors.excessLandArea?.message}
            {...form.register("excessLandArea")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Controller
            control={form.control}
            name="position"
            render={({ field, fieldState }) => (
              <SelectField
                id="unit-posisi"
                label="Posisi"
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              >
                {UNIT_POSITIONS.map((item) => (
                  <SelectItem key={item} value={item} className="min-h-10">
                    {UNIT_POSITION_LABEL[item]}
                  </SelectItem>
                ))}
              </SelectField>
            )}
          />
          <TextField
            label="Hadap (opsional)"
            placeholder="Contoh: Utara"
            error={form.formState.errors.facing?.message}
            {...form.register("facing")}
          />
          <TextField
            label="Harga (Rp)"
            inputMode="numeric"
            error={form.formState.errors.price?.message}
            {...form.register("price")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan unit" />
      </form>
    </FormDialog>
  );
}

export function HoldDialog({
  unit,
  hours,
  leads,
}: {
  unit: StockUnit;
  hours: number;
  leads: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<HoldUnitInput>({
    resolver: zodResolver(holdUnitSchema),
    defaultValues: { unitId: unit.id, leadId: null, note: "" },
  });
  const { execute, result, isExecuting, reset } = useAction(holdUnitAction, {
    onSuccess() {
      toast.success(`Unit ${unit.code} di-hold ${String(hours)} jam.`);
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
        if (next) form.reset({ unitId: unit.id, leadId: null, note: "" });
        setOpen(next);
      }}
      title={`Hold unit ${unit.code}`}
      description={`Unit ditahan ${String(hours)} jam, lalu otomatis tersedia lagi.`}
      icon={LockIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={`Hold unit ${unit.code}`}>
          <Icon icon={LockIcon} size={16} />
          Hold
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Hold unit"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        {leads.length > 0 ? (
          <Controller
            control={form.control}
            name="leadId"
            render={({ field }) => (
              <SelectField
                id="hold-lead"
                label="Untuk lead (opsional)"
                value={field.value ?? undefined}
                onChange={field.onChange}
              >
                {leads.map((item) => (
                  <SelectItem key={item.id} value={item.id} className="min-h-10">
                    {item.name}
                  </SelectItem>
                ))}
              </SelectField>
            )}
          />
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="hold-catatan">Catatan (opsional)</Label>
          <Textarea id="hold-catatan" rows={2} maxLength={300} {...form.register("note")} />
          <FieldError message={form.formState.errors.note?.message} />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={close}
          saveLabel="Hold unit"
          busyLabel="Menahan"
        />
      </form>
    </FormDialog>
  );
}

export function ReleaseHoldButton({ unit }: { unit: StockUnit }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(releaseHoldAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`Unit ${unit.code} tersedia lagi.`);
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
      title={`Lepas hold ${unit.code}?`}
      description="Unit langsung tersedia untuk semua marketing."
      confirmLabel="Ya, lepas"
      busyLabel="Melepas"
      icon={SquareUnlock02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ unitId: unit.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={`Lepas hold ${unit.code}`}>
          <Icon icon={SquareUnlock02Icon} size={16} />
          Lepas
        </Button>
      }
    />
  );
}

export function UnitSettingsDialog({
  hours,
  maxHolds,
  bookingFee,
  proofHours,
}: {
  hours: number;
  maxHolds: number;
  bookingFee: number;
  proofHours: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<UnitSettingsInput>({
    resolver: zodResolver(unitSettingsSchema),
    defaultValues: {
      holdHours: hours,
      maxHoldsPerPerson: maxHolds,
      bookingFee,
      bookingProofHours: proofHours,
    },
  });
  const { execute, result, isExecuting, reset } = useAction(saveUnitSettingsAction, {
    onSuccess() {
      toast.success("Aturan hold tersimpan.");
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
        if (next)
          form.reset({
            holdHours: hours,
            maxHoldsPerPerson: maxHolds,
            bookingFee,
            bookingProofHours: proofHours,
          });
        setOpen(next);
      }}
      title="Aturan hold dan booking"
      icon={Clock01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={18} />
          Aturan hold
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan hold"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Lama hold (jam)"
            inputMode="numeric"
            error={form.formState.errors.holdHours?.message}
            {...form.register("holdHours")}
          />
          <TextField
            label="Batas hold per orang (unit)"
            inputMode="numeric"
            error={form.formState.errors.maxHoldsPerPerson?.message}
            {...form.register("maxHoldsPerPerson")}
          />
          <TextField
            label="Booking fee (Rp)"
            inputMode="numeric"
            error={form.formState.errors.bookingFee?.message}
            {...form.register("bookingFee")}
          />
          <TextField
            label="Batas kirim bukti booking (jam)"
            inputMode="numeric"
            error={form.formState.errors.bookingProofHours?.message}
            {...form.register("bookingProofHours")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan aturan" />
      </form>
    </FormDialog>
  );
}
