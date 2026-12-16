"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  SentIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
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
import { Textarea } from "@/components/ui/textarea";
import { toJakartaDateString } from "@/lib/format";
import { cancelPriceListAction, savePriceListAction, submitPriceListAction } from "../actions";
import { priceListSchema, type PriceListInput } from "../schemas";
import type { PriceListProject, PriceListView } from "../price-lists";

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function RupiahField({
  control,
  name,
  id,
  label,
  nullable = false,
}: {
  control: Control<PriceListInput>;
  name:
    | "hookSurcharge"
    | "gardenSurcharge"
    | "excessLandPrice"
    | `items.${number}.basePrice`
    | `overrides.${number}.price`;
  id: string;
  label: string;
  nullable?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={id}>{label}</Label>
          <NumberInput
            id={id}
            prefix="Rp"
            inputMode="numeric"
            value={field.value ?? Number.NaN}
            aria-invalid={fieldState.error ? true : undefined}
            onValueChange={(value) => {
              field.onChange(Number.isNaN(value) ? (nullable ? null : value) : value);
            }}
            onBlur={field.onBlur}
          />
          <FieldError message={fieldState.error?.message} />
        </div>
      )}
    />
  );
}

function blankValues(
  list: PriceListView | undefined,
  project: PriceListProject | undefined,
  current: PriceListView | undefined,
): PriceListInput {
  const base = new Map((list ?? current)?.items.map((item) => [item.unitTypeId, item.basePrice]));
  const today = toJakartaDateString(new Date());
  const planned = list ? toJakartaDateString(list.effectiveAt) : today;
  return {
    id: list?.id,
    projectId: project?.id ?? "",
    name: list?.name ?? "",
    effectiveOn: planned >= today ? planned : today,
    hookSurcharge: (list ?? current)?.hookSurcharge ?? 0,
    gardenSurcharge: (list ?? current)?.gardenSurcharge ?? 0,
    excessLandPrice: (list ?? current)?.excessLandPrice ?? 0,
    note: list?.note ?? "",
    items: (project?.types ?? []).map((type) => ({
      unitTypeId: type.id,
      typeName: type.name,
      basePrice: base.get(type.id) ?? type.priceFrom,
    })),
    overrides: list?.overrides.map((item) => ({ unitId: item.unitId, price: item.price })) ?? [],
  };
}

export function PriceListDialog({
  list,
  projects,
  currentOf,
}: {
  list?: PriceListView;
  projects: readonly PriceListProject[];
  currentOf: Readonly<Record<string, PriceListView | undefined>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const initialProject = list
    ? projects.find((item) => item.id === list.projectId)
    : projects.find((item) => item.types.length > 0);
  const form = useForm<PriceListInput>({
    resolver: zodResolver(priceListSchema, undefined, { raw: true }),
    defaultValues: blankValues(
      list,
      initialProject,
      initialProject ? currentOf[initialProject.id] : undefined,
    ),
  });
  const items = useFieldArray({ control: form.control, name: "items" });
  const overrides = useFieldArray({ control: form.control, name: "overrides" });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const project = projects.find((item) => item.id === projectId);
  const saleUnits = (project?.units ?? []).filter(
    (unit) => unit.status === "tersedia" || unit.status === "hold",
  );
  const { execute, result, isExecuting, reset } = useAction(savePriceListAction, {
    onSuccess() {
      toast.success(list ? "Draf daftar harga diperbarui." : "Draf daftar harga dibuat.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  const title = list ? `Ubah daftar harga versi ${String(list.version)}` : "Buat daftar harga";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(
            blankValues(
              list,
              initialProject,
              initialProject ? currentOf[initialProject.id] : undefined,
            ),
          );
        }
        setOpen(next);
      }}
      title={title}
      description="Harga baru berlaku setelah disetujui Direktur Utama."
      icon={list ? PencilEdit01Icon : Tag01Icon}
      busy={isExecuting}
      trigger={
        list ? (
          <Button type="button" size="sm" variant="outline" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={!initialProject}>
            <Icon icon={PlusSignIcon} size={18} />
            Buat daftar harga
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Data daftar harga"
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
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="harga-proyek">Proyek</Label>
                <Select
                  value={field.value}
                  disabled={!!list}
                  onValueChange={(value) => {
                    const next = projects.find((item) => item.id === value);
                    const values = blankValues(undefined, next, currentOf[value]);
                    field.onChange(value);
                    items.replace(values.items);
                    overrides.replace([]);
                    form.setValue("hookSurcharge", values.hookSurcharge);
                    form.setValue("gardenSurcharge", values.gardenSurcharge);
                    form.setValue("excessLandPrice", values.excessLandPrice);
                  }}
                >
                  <SelectTrigger
                    id="harga-proyek"
                    className="h-11 w-full rounded-md px-3"
                    aria-invalid={fieldState.error ? true : undefined}
                  >
                    <SelectValue placeholder="Pilih" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {projects
                      .filter((item) => item.types.length > 0)
                      .map((item) => (
                        <SelectItem key={item.id} value={item.id} className="min-h-10">
                          {item.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <FieldError message={fieldState.error?.message} />
              </div>
            )}
          />
          <TextField
            label="Nama daftar harga"
            placeholder="Contoh: Harga Januari 2027"
            error={errors.name?.message}
            {...form.register("name")}
          />
          <TextField
            label="Berlaku mulai"
            type="date"
            min={toJakartaDateString(new Date())}
            error={errors.effectiveOn?.message}
            {...form.register("effectiveOn")}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Harga dasar per tipe</legend>
          {items.fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">Proyek ini belum punya tipe unit.</p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {items.fields.map((item, index) => (
              <RupiahField
                key={item.id}
                control={form.control}
                name={`items.${index}.basePrice`}
                id={`harga-tipe-${String(index)}`}
                label={`Harga ${item.typeName}`}
                nullable
              />
            ))}
          </div>
          <FieldError message={errors.items?.root?.message ?? errors.items?.message} />
        </fieldset>

        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-1 text-sm font-medium">Tambahan per kavling</legend>
          <RupiahField
            control={form.control}
            name="hookSurcharge"
            id="harga-hook"
            label="Tambahan hook"
          />
          <RupiahField
            control={form.control}
            name="gardenSurcharge"
            id="harga-taman"
            label="Tambahan depan taman"
          />
          <RupiahField
            control={form.control}
            name="excessLandPrice"
            id="harga-tanah"
            label="Kelebihan tanah per m2"
          />
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Harga khusus per unit</legend>
          {overrides.fields.map((item, index) => (
            <div
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2"
            >
              <Controller
                control={form.control}
                name={`overrides.${index}.unitId`}
                render={({ field, fieldState }) => (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor={`harga-unit-${String(index)}`}>Unit {String(index + 1)}</Label>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id={`harga-unit-${String(index)}`}
                        className="h-11 w-full rounded-md px-3"
                        aria-invalid={fieldState.error ? true : undefined}
                      >
                        <SelectValue placeholder="Pilih unit" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {saleUnits.map((unit) => (
                          <SelectItem key={unit.id} value={unit.id} className="min-h-10">
                            {unit.code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={fieldState.error?.message} />
                  </div>
                )}
              />
              <RupiahField
                control={form.control}
                name={`overrides.${index}.price`}
                id={`harga-khusus-${String(index)}`}
                label={`Harga unit ${String(index + 1)}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-6"
                aria-label={`Hapus harga khusus ${String(index + 1)}`}
                onClick={() => {
                  overrides.remove(index);
                }}
              >
                <Icon icon={Delete02Icon} size={16} />
              </Button>
            </div>
          ))}
          <FieldError message={errors.overrides?.root?.message ?? errors.overrides?.message} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            disabled={saleUnits.length === 0}
            onClick={() => {
              overrides.append({ unitId: "", price: Number.NaN });
            }}
          >
            <Icon icon={PlusSignIcon} size={16} />
            Tambah harga khusus
          </Button>
        </fieldset>

        <div className="grid gap-1.5">
          <Label htmlFor="harga-catatan">Catatan (opsional)</Label>
          <Textarea
            id="harga-catatan"
            rows={2}
            aria-invalid={errors.note ? true : undefined}
            {...form.register("note")}
          />
          <FieldError message={errors.note?.message} />
        </div>
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan draf" />
      </form>
    </FormDialog>
  );
}

export function SubmitPriceListButton({ list, owner }: { list: PriceListView; owner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(submitPriceListAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(
        data.status === "berlaku"
          ? "Daftar harga berlaku. Harga unit sudah diperbarui."
          : data.status === "disetujui"
            ? "Daftar harga disetujui dan menunggu tanggal berlaku."
            : "Daftar harga diajukan ke Direktur Utama.",
      );
      router.refresh();
    },
  });
  const label = owner ? "Setujui dan terbitkan" : "Ajukan persetujuan";
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      tone="primary"
      icon={SentIcon}
      title={`${label} versi ${String(list.version)}?`}
      description="Setelah diajukan, daftar harga tidak bisa diubah."
      confirmLabel={owner ? "Ya, terbitkan" : "Ya, ajukan"}
      busyLabel="Mengirim"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: list.id });
      }}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={SentIcon} size={16} />
          {label}
        </Button>
      }
    />
  );
}

export function CancelPriceListButton({ list }: { list: PriceListView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(cancelPriceListAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Daftar harga dibatalkan.");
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
      icon={Cancel01Icon}
      title={`Batalkan daftar harga versi ${String(list.version)}?`}
      description="Harga unit tidak berubah."
      confirmLabel="Ya, batalkan"
      busyLabel="Membatalkan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: list.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan
        </Button>
      }
    />
  );
}
