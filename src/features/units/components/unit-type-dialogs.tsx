"use client";

import { useRef, useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  Home04Icon,
  ImageUpload01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { compressImage, ImageCompressionError } from "@/lib/image";
import { removeFloorPlanAction, removeUnitTypeAction, saveUnitTypeAction } from "../actions";
import { unitTypeSchema, type UnitTypeInput } from "../schemas";
import type { ManagedUnitType } from "../queries";

const UPLOAD_URL = "/portal/crm/tipe-unit/denah";

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function LinesField({
  id,
  label,
  error,
  ...props
}: { id: string; label: string; error?: string } & ComponentProps<typeof Textarea>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} rows={3} aria-invalid={error ? true : undefined} {...props} />
      <FieldError message={error} />
    </div>
  );
}

function blankValues(
  type: ManagedUnitType | undefined,
  projects: readonly { id: string }[],
): UnitTypeInput {
  return {
    id: type?.id,
    projectId: type?.projectId ?? projects[0]?.id ?? "",
    name: type?.name ?? "",
    landArea: type?.landArea ?? "",
    buildingArea: type?.buildingArea ?? "",
    bedrooms: type?.bedrooms ?? 2,
    bathrooms: type?.bathrooms ?? 1,
    floors: type?.floors ?? 1,
    priceFrom: type?.priceFrom ?? "",
    showPrice: type?.showPrice ?? true,
    features: type?.features.join("\n") ?? "",
    priceIncludes: type?.priceIncludes.join("\n") ?? "",
    priceExcludes: type?.priceExcludes.join("\n") ?? "",
    materials: type?.materials ?? [],
  };
}

export function UnitTypeDialog({
  type,
  projects,
}: {
  type?: ManagedUnitType;
  projects: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<UnitTypeInput>({
    resolver: zodResolver(unitTypeSchema, undefined, { raw: true }),
    defaultValues: blankValues(type, projects),
  });
  const materials = useFieldArray({ control: form.control, name: "materials" });
  const { execute, result, isExecuting, reset } = useAction(saveUnitTypeAction, {
    onSuccess() {
      toast.success(type ? "Tipe unit diperbarui." : "Tipe unit ditambahkan.");
      setOpen(false);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  const title = type ? `Ubah tipe ${type.name}` : "Tambah tipe unit";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blankValues(type, projects));
        setOpen(next);
      }}
      title={title}
      icon={type ? PencilEdit01Icon : Home04Icon}
      busy={isExecuting}
      trigger={
        type ? (
          <Button type="button" size="sm" variant="outline" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={18} />
            Tambah tipe
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Data tipe unit"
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
                <Label htmlFor="tipe-proyek">Proyek</Label>
                <Select value={field.value} onValueChange={field.onChange} disabled={!!type}>
                  <SelectTrigger
                    id="tipe-proyek"
                    className="h-11 w-full rounded-md px-3"
                    aria-invalid={fieldState.error ? true : undefined}
                  >
                    <SelectValue placeholder="Pilih" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {projects.map((item) => (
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
            label="Nama tipe"
            placeholder="Contoh: Tipe 36/60"
            error={errors.name?.message}
            {...form.register("name")}
          />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <TextField
            label="Luas tanah (m2)"
            inputMode="decimal"
            error={errors.landArea?.message}
            {...form.register("landArea")}
          />
          <TextField
            label="Luas bangunan (m2)"
            inputMode="decimal"
            error={errors.buildingArea?.message}
            {...form.register("buildingArea")}
          />
          <TextField
            label="Kamar tidur"
            inputMode="numeric"
            error={errors.bedrooms?.message}
            {...form.register("bedrooms")}
          />
          <TextField
            label="Kamar mandi"
            inputMode="numeric"
            error={errors.bathrooms?.message}
            {...form.register("bathrooms")}
          />
          <TextField
            label="Lantai"
            inputMode="numeric"
            error={errors.floors?.message}
            {...form.register("floors")}
          />
        </div>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <TextField
            label="Harga mulai (Rp, opsional)"
            inputMode="numeric"
            error={errors.priceFrom?.message}
            {...form.register("priceFrom")}
          />
          <Controller
            control={form.control}
            name="showPrice"
            render={({ field }) => (
              <div className="flex min-h-11 items-center gap-2">
                <Checkbox
                  id="tipe-tampil-harga"
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                  }}
                  className="size-5"
                />
                <Label htmlFor="tipe-tampil-harga" className="font-normal">
                  Tampilkan harga di website
                </Label>
              </div>
            )}
          />
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Spesifikasi bangunan</legend>
          {materials.fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada spesifikasi.</p>
          ) : null}
          {materials.fields.map((item, index) => (
            <div
              key={item.id}
              className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-start gap-2"
            >
              <TextField
                label={`Bagian ${String(index + 1)}`}
                placeholder="Pondasi"
                error={errors.materials?.[index]?.label?.message}
                {...form.register(`materials.${index}.label`)}
              />
              <TextField
                label={`Material ${String(index + 1)}`}
                placeholder="Batu kali"
                error={errors.materials?.[index]?.value?.message}
                {...form.register(`materials.${index}.value`)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-6"
                aria-label={`Hapus spesifikasi ${String(index + 1)}`}
                onClick={() => {
                  materials.remove(index);
                }}
              >
                <Icon icon={Delete02Icon} size={16} />
              </Button>
            </div>
          ))}
          <FieldError message={errors.materials?.root?.message ?? errors.materials?.message} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              materials.append({ label: "", value: "" });
            }}
          >
            <Icon icon={PlusSignIcon} size={16} />
            Tambah spesifikasi
          </Button>
        </fieldset>
        <LinesField
          id="tipe-fasilitas"
          label="Fasilitas unit (satu per baris)"
          error={errors.features?.message}
          {...form.register("features")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <LinesField
            id="tipe-termasuk"
            label="Harga sudah termasuk (satu per baris)"
            error={errors.priceIncludes?.message}
            {...form.register("priceIncludes")}
          />
          <LinesField
            id="tipe-belum"
            label="Belum termasuk (satu per baris)"
            error={errors.priceExcludes?.message}
            {...form.register("priceExcludes")}
          />
        </div>
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan tipe" />
      </form>
    </FormDialog>
  );
}

export function FloorPlanUpload({ type }: { type: ManagedUnitType }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const replace = type.floorPlan !== null;
  const upload = async (file: File) => {
    setProblem(undefined);
    setBusy(true);
    try {
      const ready = await compressImage(file, "content");
      const body = new FormData();
      body.set("tipe", type.id);
      body.set("gambar", ready.file);
      const response = await fetch(UPLOAD_URL, { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok) {
        setProblem(json?.message ?? "Denah gagal diunggah. Coba lagi.");
        return;
      }
      toast.success(replace ? "Denah diganti." : "Denah tersimpan.");
      router.refresh();
    } catch (error) {
      setProblem(
        error instanceof ImageCompressionError
          ? error.message
          : "Denah gagal diunggah. Periksa koneksi, lalu coba lagi.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="grid gap-1.5">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={`Gambar denah ${type.name}`}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <Icon icon={ImageUpload01Icon} size={16} />
        {busy ? "Mengunggah" : replace ? "Ganti denah" : "Unggah denah"}
      </Button>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function RemoveFloorPlanButton({ type }: { type: ManagedUnitType }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeFloorPlanAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Denah dihapus.");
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
      title={`Hapus denah ${type.name}?`}
      description="Denah langsung hilang dari website."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: type.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus denah
        </Button>
      }
    />
  );
}

export function RemoveUnitTypeButton({ type }: { type: ManagedUnitType }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeUnitTypeAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`Tipe ${type.name} dihapus.`);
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
      title={`Hapus tipe ${type.name}?`}
      description="Tipe hilang dari portal dan website."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: type.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus tipe
        </Button>
      }
    />
  );
}
