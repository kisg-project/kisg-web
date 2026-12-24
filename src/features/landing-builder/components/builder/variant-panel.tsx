"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  ArrowUp02Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { weightShares } from "@/lib/ab-test";
import {
  createLandingVariantAction,
  deleteLandingPageAction,
  promoteLandingVariantAction,
  saveVariantSettingsAction,
} from "../../actions/builder";
import {
  LP_STATUS_LABEL,
  LP_VARIANT_STATUS_LABEL,
  LP_VARIANT_STATUSES,
  MAX_LP_VARIANTS,
  variantSettingsSchema,
  type LpStatus,
  type VariantSettingsInput,
} from "../../schemas/builder";
import { variantLabel } from "../../utils/variants";

export interface VariantPanelItem {
  id: string;
  key: string;
  status: LpStatus;
  weight: number;
  visitors: number;
  leads: number;
}

const conversion = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function rate(leads: number, visitors: number): string {
  return visitors > 0 ? `${conversion.format((leads / visitors) * 100)}%` : "-";
}

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    toast.success(message);
    close();
    router.refresh();
  };
}

function AddVariantDialog({
  parentId,
  sources,
  disabled,
}: {
  parentId: string;
  sources: { id: string; label: string }[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState(parentId);
  const onSuccess = useDone("Varian dibuat sebagai draf.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(createLandingVariantAction, {
    onSuccess,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setSource(parentId);
          reset();
        }
        setOpen(next);
      }}
      title="Tambah varian"
      description="Blok disalin dari sumber yang dipilih. Status awal draf."
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button variant="outline" disabled={disabled}>
          <Icon icon={PlusSignIcon} aria-hidden="true" />
          Tambah varian
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Form tambah varian"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          execute({ parentId, ...(source === parentId ? {} : { sourceId: source }) });
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="varian-sumber">Salin blok dari</Label>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger id="varian-sumber" className="h-11 w-full rounded-md px-3">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {sources.map((item) => (
                <SelectItem key={item.id} value={item.id} className="min-h-10">
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          saveLabel="Buat varian"
          busyLabel="Membuat"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

function SettingsDialog({ item }: { item: VariantPanelItem }) {
  const [open, setOpen] = useState(false);
  const label = variantLabel(item.key);
  const isMain = item.key === "a";
  const initial: VariantSettingsInput = {
    id: item.id,
    weight: item.weight,
    ...(isMain ? {} : { status: item.status === "terbit" ? "terbit" : "draft" }),
  };
  const form = useForm<VariantSettingsInput>({
    resolver: zodResolver(variantSettingsSchema),
    defaultValues: initial,
  });
  const onSuccess = useDone(`${label} disimpan.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveVariantSettingsAction, {
    onSuccess,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          form.reset(initial);
          reset();
        }
        setOpen(next);
      }}
      title={`Atur ${label}`}
      description="Bobot menentukan porsi pengunjung yang melihat versi ini."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Atur ${label}`}>
          <Icon icon={Settings02Icon} aria-hidden="true" />
          Atur
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Form atur ${label}`}
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <TextField
          label="Bobot (0 sampai 100)"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          error={form.formState.errors.weight?.message}
          {...form.register("weight", { valueAsNumber: true })}
        />
        {isMain ? null : (
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`varian-status-${item.key}`}>Status</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id={`varian-status-${item.key}`}
                    className="h-11 w-full rounded-md px-3"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {LP_VARIANT_STATUSES.map((status) => (
                      <SelectItem key={status} value={status} className="min-h-10">
                        {LP_VARIANT_STATUS_LABEL[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
        )}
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

function PromoteButton({ item }: { item: VariantPanelItem }) {
  const [open, setOpen] = useState(false);
  const label = variantLabel(item.key);
  const onSuccess = useDone(`${label} sekarang menjadi versi utama.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result } = useAction(promoteLandingVariantAction, { onSuccess });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      tone="primary"
      icon={ArrowUp02Icon}
      title={`Jadikan ${label} versi utama?`}
      description="Blok versi utama diganti dengan blok varian ini, lalu varian dihapus."
      confirmLabel="Jadikan utama"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: item.id });
      }}
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Jadikan ${label} versi utama`}>
          <Icon icon={ArrowUp02Icon} aria-hidden="true" />
          Jadikan utama
        </Button>
      }
    />
  );
}

function DeleteVariantButton({ item }: { item: VariantPanelItem }) {
  const [open, setOpen] = useState(false);
  const label = variantLabel(item.key);
  const onSuccess = useDone(`${label} dihapus.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result } = useAction(deleteLandingPageAction, { onSuccess });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      icon={Delete02Icon}
      title={`Hapus ${label}?`}
      description="Pengunjung varian ini dialihkan ke versi lain. Data kunjungan dan lead tetap tersimpan."
      confirmLabel="Hapus varian"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: item.id });
      }}
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Hapus ${label}`}>
          <Icon icon={Delete02Icon} aria-hidden="true" />
          Hapus
        </Button>
      }
    />
  );
}

export function VariantPanel({
  parentId,
  parentLive,
  items,
}: {
  parentId: string;
  parentLive: boolean;
  items: VariantPanelItem[];
}) {
  const active = items.map((item) => parentLive && (item.key === "a" || item.status === "terbit"));
  const shares = weightShares(
    items.map((item, index) => ({ weight: active[index] ? item.weight : 0 })),
  );
  const variantCount = items.length - 1;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 className="text-base font-semibold">Varian A/B</h2>
          <p className="text-xs text-muted-foreground">Statistik 30 hari terakhir.</p>
        </div>
        <AddVariantDialog
          parentId={parentId}
          disabled={variantCount >= MAX_LP_VARIANTS}
          sources={items.map((item) => ({ id: item.id, label: variantLabel(item.key) }))}
        />
      </div>
      <ul aria-label="Daftar varian" className="grid gap-2">
        {items.map((item, index) => {
          const label = variantLabel(item.key);
          const isMain = item.key === "a";
          return (
            <li
              key={item.id}
              aria-label={label}
              className="grid gap-3 rounded-xl border border-(--line-strong) p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold text-primary-800 uppercase dark:bg-primary-950 dark:text-primary-200"
                >
                  {item.key}
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{label}</span>
                    <Badge variant={active[index] ? "default" : "secondary"}>
                      {isMain
                        ? LP_STATUS_LABEL[item.status]
                        : LP_VARIANT_STATUS_LABEL[item.status === "terbit" ? "terbit" : "draft"]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {`${String(shares[index] ?? 0)}% pengunjung, bobot ${String(item.weight)}`}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {`${String(item.visitors)} pengunjung, ${String(item.leads)} lead, konversi ${rate(item.leads, item.visitors)}`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1">
                {isMain ? null : (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/cms/landing-page/${item.id}`} aria-label={`Ubah blok ${label}`}>
                      <Icon icon={PencilEdit01Icon} aria-hidden="true" />
                      Ubah blok
                    </Link>
                  </Button>
                )}
                <SettingsDialog item={item} />
                {isMain ? null : <PromoteButton item={item} />}
                {isMain ? null : <DeleteVariantButton item={item} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
