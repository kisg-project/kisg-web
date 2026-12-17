"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Archive02Icon,
  ArrowTurnBackwardIcon,
  Delete02Icon,
  Image01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  ToolsIcon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  ASSET_CATEGORIES,
  ASSET_CATEGORY_LABEL,
  ASSET_CONDITIONS,
  ASSET_CONDITION_LABEL,
  ASSET_DISPOSALS,
  ASSET_DISPOSAL_LABEL,
  ASSET_PHOTO_MAX_BYTES,
} from "@/config/assets";
import { compressImage } from "@/lib/image";
import {
  assignAssetAction,
  deleteAssetAction,
  disposeAssetAction,
  repairAssetAction,
  returnAssetAction,
  saveAssetAction,
} from "../actions";
import type { Asset, AssetBoard } from "../queries";
import { assetSchema, assignAssetSchema, disposeAssetSchema, returnAssetSchema } from "../schemas";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function photoUploadUrl(): string {
  return window.location.pathname.startsWith("/portal") ? "/portal/aset/foto" : "/aset/foto";
}

async function uploadPhoto(file: File): Promise<string> {
  const ready = (await compressImage(file, "siteReport")).file;
  if (ready.size > ASSET_PHOTO_MAX_BYTES) throw new Error("Ukuran foto maksimal 1 MB.");
  const body = new FormData();
  body.set("file", ready);
  const response = await fetch(photoUploadUrl(), { method: "POST", body });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    path?: string;
    message?: string;
  } | null;
  if (!response.ok || !json?.ok || !json.path) {
    throw new Error(json?.message ?? "Foto gagal diunggah. Coba lagi.");
  }
  return json.path;
}

function MoneyField({
  id,
  label,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  error?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NumberInput
        id={id}
        prefix="Rp"
        value={value}
        aria-invalid={error ? true : undefined}
        onValueChange={onChange}
      />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

interface AssetForm {
  name: string;
  category: string;
  brand: string;
  model: string;
  serialNumber: string;
  plateNumber: string;
  purchaseDate: string;
  purchasePrice: number;
  usefulLifeMonths: number;
  residualValue: number;
  location: string;
  condition: string;
  notes: string;
}

function formOf(asset?: Asset): AssetForm {
  return {
    name: asset?.name ?? "",
    category: asset?.category ?? "",
    brand: asset?.brand ?? "",
    model: asset?.model ?? "",
    serialNumber: asset?.serialNumber ?? "",
    plateNumber: asset?.plateNumber ?? "",
    purchaseDate: asset?.purchaseDate ?? "",
    purchasePrice: asset?.purchasePrice ?? Number.NaN,
    usefulLifeMonths: asset?.usefulLifeMonths ?? 48,
    residualValue: asset?.residualValue ?? 0,
    location: asset?.location ?? "",
    condition: asset?.condition ?? "baik",
    notes: asset?.notes ?? "",
  };
}

export function AssetDialog({ asset, today }: { asset?: Asset; today: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<AssetForm>(() => formOf(asset));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  const done = useDone(asset ? "Aset diperbarui." : "Aset dicatat.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveAssetAction, { onSuccess: done });
  const set = <K extends keyof AssetForm>(key: K, value: AssetForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const busy = uploading || isExecuting;
  const title = asset ? `Ubah aset ${asset.code}` : "Tambah aset";
  const prefix = asset?.id ?? "baru";
  const text = (key: keyof AssetForm, label: string, type?: string) => (
    <TextField
      label={label}
      type={type}
      max={type === "date" ? today : undefined}
      value={String(form[key])}
      error={errors[key]}
      onChange={(event) => {
        set(key, event.target.value);
      }}
    />
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(formOf(asset));
          setFile(null);
          setErrors({});
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Penyusutan dihitung garis lurus per bulan."
      icon={asset ? PencilEdit01Icon : PlusSignIcon}
      busy={busy}
      trigger={
        asset ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah aset
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const payload = { id: asset?.id ?? null, ...form, photoPath: null };
          const check = assetSchema.safeParse(payload);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          setProblem(undefined);
          void (async () => {
            let photoPath: string | null = null;
            if (file) {
              setUploading(true);
              try {
                photoPath = await uploadPhoto(file);
              } catch (error) {
                setProblem(
                  error instanceof Error ? error.message : "Foto gagal diunggah. Coba lagi.",
                );
                return;
              } finally {
                setUploading(false);
              }
            }
            execute({
              ...payload,
              category: check.data.category,
              condition: check.data.condition,
              photoPath,
            });
          })();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {text("name", "Nama aset")}
          <Choice
            id={`aset-kategori-${prefix}`}
            label="Kategori"
            value={form.category}
            onChange={(value) => {
              set("category", value);
            }}
            error={errors.category}
            options={ASSET_CATEGORIES.map((value) => ({
              value,
              label: ASSET_CATEGORY_LABEL[value],
            }))}
          />
          {text("brand", "Merek (opsional)")}
          {text("model", "Model (opsional)")}
          {text("serialNumber", "Nomor seri (opsional)")}
          {text(
            "plateNumber",
            form.category === "kendaraan" ? "Nomor polisi" : "Nomor polisi (opsional)",
          )}
          {text("purchaseDate", "Tanggal beli", "date")}
          <MoneyField
            id={`aset-harga-${prefix}`}
            label="Harga beli"
            value={form.purchasePrice}
            onChange={(value) => {
              set("purchasePrice", value);
            }}
            error={errors.purchasePrice}
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`aset-umur-${prefix}`}>Umur ekonomis (bulan)</Label>
            <NumberInput
              id={`aset-umur-${prefix}`}
              value={form.usefulLifeMonths}
              aria-invalid={errors.usefulLifeMonths ? true : undefined}
              onValueChange={(value) => {
                set("usefulLifeMonths", value);
              }}
            />
            {errors.usefulLifeMonths ? (
              <p className="text-xs text-destructive">{errors.usefulLifeMonths}</p>
            ) : null}
          </div>
          <MoneyField
            id={`aset-sisa-${prefix}`}
            label="Nilai sisa"
            value={form.residualValue}
            onChange={(value) => {
              set("residualValue", value);
            }}
            error={errors.residualValue}
          />
          {text("location", "Lokasi (opsional)")}
          <Choice
            id={`aset-kondisi-${prefix}`}
            label="Kondisi"
            value={form.condition}
            onChange={(value) => {
              set("condition", value);
            }}
            error={errors.condition}
            options={ASSET_CONDITIONS.map((value) => ({
              value,
              label: ASSET_CONDITION_LABEL[value],
            }))}
          />
        </div>
        <NoteField
          id={`aset-catatan-${prefix}`}
          label="Catatan (opsional)"
          value={form.notes}
          onChange={(value) => {
            set("notes", value);
          }}
          error={errors.notes}
        />
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Foto aset"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              input.current?.click();
            }}
          >
            <Icon icon={Image01Icon} size={16} />
            {asset?.photoUrl ? "Ganti foto" : "Pilih foto"}
          </Button>
          <span className="text-xs text-muted-foreground">
            {file ? file.name : "Foto opsional."}
          </span>
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel={asset ? "Simpan perubahan" : "Simpan aset"}
        />
      </form>
    </FormDialog>
  );
}

export function AssignDialog({ asset, staff }: { asset: Asset; staff: AssetBoard["staff"] }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [condition, setCondition] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Aset diserahkan. Penerima diminta konfirmasi.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(assignAssetAction, {
    onSuccess: done,
  });
  const title = `Serahkan ${asset.code}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setCondition(asset.condition === "rusak" ? "" : asset.condition);
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={asset.name}
      icon={UserAdd01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={UserAdd01Icon} size={16} />
          Serahkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { assetId: asset.id, userId, condition, note };
          const check = assignAssetSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, condition: check.data.condition });
        }}
      >
        <Choice
          id={`serah-penerima-${asset.id}`}
          label="Penerima"
          value={userId}
          onChange={setUserId}
          error={errors.userId}
          options={staff.map((person) => ({ value: person.id, label: person.name }))}
        />
        <Choice
          id={`serah-kondisi-${asset.id}`}
          label="Kondisi saat diserahkan"
          value={condition}
          onChange={setCondition}
          error={errors.condition}
          options={(["baik", "perlu_perbaikan"] as const).map((value) => ({
            value,
            label: ASSET_CONDITION_LABEL[value],
          }))}
        />
        <NoteField
          id={`serah-catatan-${asset.id}`}
          label="Kelengkapan dan catatan"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Serahkan"
        />
      </form>
    </FormDialog>
  );
}

export function ReturnDialog({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  const [condition, setCondition] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Aset diterima kembali.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(returnAssetAction, {
    onSuccess: done,
  });
  const holder = asset.holder;
  if (!holder) return null;
  const title = `Terima kembali ${asset.code}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setCondition("");
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Dari ${holder.name}. Kondisi selain Baik membuat aset masuk perbaikan.`}
      icon={ArrowTurnBackwardIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={ArrowTurnBackwardIcon} size={16} />
          Terima kembali
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { assignmentId: holder.assignmentId, condition, note };
          const check = returnAssetSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, condition: check.data.condition });
        }}
      >
        <Choice
          id={`kembali-kondisi-${asset.id}`}
          label="Kondisi saat diterima"
          value={condition}
          onChange={setCondition}
          error={errors.condition}
          options={ASSET_CONDITIONS.map((value) => ({
            value,
            label: ASSET_CONDITION_LABEL[value],
          }))}
        />
        <NoteField
          id={`kembali-catatan-${asset.id}`}
          label="Catatan (opsional)"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Terima aset"
        />
      </form>
    </FormDialog>
  );
}

export function RepairButton({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  const toRepair = asset.status === "tersedia";
  const done = useDone(toRepair ? "Aset masuk perbaikan." : "Aset kembali tersedia.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(repairAssetAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={toRepair ? `Kirim ${asset.code} ke perbaikan?` : `Selesai perbaikan ${asset.code}?`}
      description={
        toRepair ? "Aset tidak bisa diserahkan selama diperbaiki." : "Kondisi aset menjadi Baik."
      }
      confirmLabel={toRepair ? "Ya, perbaiki" : "Ya, selesai"}
      icon={ToolsIcon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ assetId: asset.id, inRepair: toRepair });
      }}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={ToolsIcon} size={16} />
          {toRepair ? "Kirim ke perbaikan" : "Selesai perbaikan"}
        </Button>
      }
    />
  );
}

export function DisposeDialog({ asset, today }: { asset: Asset; today: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("");
  const [disposedOn, setDisposedOn] = useState(today);
  const [value, setValue] = useState(Number.NaN);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Aset dilepas.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(disposeAssetAction, {
    onSuccess: done,
  });
  const title = `Lepas aset ${asset.code}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setKind("");
          setDisposedOn(today);
          setValue(Number.NaN);
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Aset yang dilepas tidak bisa diserahkan atau diubah lagi."
      icon={Archive02Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Archive02Icon} size={16} />
          Lepas aset
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            assetId: asset.id,
            kind,
            disposedOn,
            value: kind === "dijual" && !Number.isNaN(value) ? value : null,
            note,
          };
          const check = disposeAssetSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, kind: check.data.kind });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`lepas-cara-${asset.id}`}
            label="Cara pelepasan"
            value={kind}
            onChange={setKind}
            error={errors.kind}
            options={ASSET_DISPOSALS.map((item) => ({
              value: item,
              label: ASSET_DISPOSAL_LABEL[item],
            }))}
          />
          <TextField
            label="Tanggal pelepasan"
            type="date"
            max={today}
            value={disposedOn}
            error={errors.disposedOn}
            onChange={(event) => {
              setDisposedOn(event.target.value);
            }}
          />
        </div>
        {kind === "dijual" ? (
          <MoneyField
            id={`lepas-nilai-${asset.id}`}
            label="Nilai jual"
            value={value}
            onChange={setValue}
            error={errors.value}
          />
        ) : null}
        <NoteField
          id={`lepas-alasan-${asset.id}`}
          label="Alasan pelepasan"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Lepas aset"
          tone="danger"
        />
      </form>
    </FormDialog>
  );
}

export function DeleteAssetButton({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Aset dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(deleteAssetAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Hapus ${asset.code}?`}
      description="Hanya untuk aset yang salah dicatat dan belum pernah diserahkan."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ assetId: asset.id });
      }}
      trigger={
        <Button type="button" variant="ghost">
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}
