"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  DiscountTag01Icon,
  PencilEdit01Icon,
  PercentSquareIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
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
import { formatRupiah } from "@/lib/format";
import { requestDiscountAction, saveDiscountLimitsAction, savePromoAction } from "../actions";
import type { DiscountLimits, Promo } from "../queries";
import {
  discountLimitsSchema,
  discountRequestSchema,
  promoSchema,
  type DiscountLimitsInput,
  type DiscountRequestInput,
  type PromoInput,
} from "../schemas";

const MANUAL = "manual";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function promoLabel(promo: Pick<Promo, "name" | "kind" | "amount" | "percent">): string {
  return `${promo.name}, ${promo.kind === "nominal" ? formatRupiah(promo.amount ?? 0) : `${String(promo.percent ?? 0).replace(".", ",")}%`}`;
}

export function DiscountRequestDialog({
  dealId,
  code,
  promos,
}: {
  dealId: string;
  code: string;
  promos: readonly Promo[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): DiscountRequestInput => ({ dealId, promoId: null, amount: "", reason: "" });
  const form = useForm<DiscountRequestInput>({
    resolver: zodResolver(discountRequestSchema),
    defaultValues: blank(),
  });
  const promoId = useWatch({ control: form.control, name: "promoId" });
  const { execute, isExecuting, result, reset } = useAction(requestDiscountAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(
        data.applied
          ? `Diskon ${formatRupiah(data.amount)} berlaku.`
          : "Diskon diajukan untuk persetujuan.",
      );
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = `Ajukan diskon ${code}`;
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
      description="Promo dan diskon dalam batas peran langsung berlaku. Di atas batas perlu persetujuan."
      icon={DiscountTag01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={DiscountTag01Icon} size={16} />
          Ajukan diskon
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Diskon harga"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="promoId"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`jenis-diskon-${dealId}`}>Jenis diskon</Label>
              <Select
                value={field.value ?? MANUAL}
                onValueChange={(value) => {
                  field.onChange(value === MANUAL ? null : value);
                }}
              >
                <SelectTrigger
                  id={`jenis-diskon-${dealId}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value={MANUAL} className="min-h-10">
                    Diskon khusus
                  </SelectItem>
                  {promos.map((promo) => (
                    <SelectItem key={promo.id} value={promo.id} className="min-h-10">
                      {promoLabel(promo)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        {promoId ? null : (
          <>
            <TextField
              label="Nominal diskon (Rp)"
              inputMode="numeric"
              error={errors.amount?.message}
              {...form.register("amount")}
            />
            <div className="grid gap-1.5">
              <Label htmlFor={`alasan-diskon-${dealId}`}>Alasan</Label>
              <Textarea
                id={`alasan-diskon-${dealId}`}
                rows={2}
                maxLength={500}
                aria-invalid={errors.reason ? true : undefined}
                {...form.register("reason")}
              />
              {errors.reason?.message ? (
                <p className="text-sm text-destructive">{errors.reason.message}</p>
              ) : null}
            </div>
          </>
        )}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ajukan diskon"
          busyLabel="Mengajukan"
        />
      </form>
    </FormDialog>
  );
}

export function DiscountLimitsDialog({ limits }: { limits: DiscountLimits }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): DiscountLimitsInput => ({
    maxMarketing: limits.maxMarketing === null ? "" : String(limits.maxMarketing),
    maxManager: limits.maxManager === null ? "" : String(limits.maxManager),
  });
  const form = useForm<DiscountLimitsInput>({
    resolver: zodResolver(discountLimitsSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveDiscountLimitsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Batas diskon tersimpan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(values());
          reset();
        }
        setOpen(next);
      }}
      title="Batas diskon"
      description="Persen dari harga unit. Di atas batas perlu persetujuan."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button
          type="button"
          size="sm"
          variant={limits.maxMarketing === null ? "default" : "outline"}
        >
          <Icon icon={Settings02Icon} size={18} />
          Batas diskon
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Batas diskon"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Batas marketing (%)"
            inputMode="decimal"
            error={errors.maxMarketing?.message}
            {...form.register("maxMarketing")}
          />
          <TextField
            label="Batas manajer marketing (%)"
            inputMode="decimal"
            error={errors.maxManager?.message}
            {...form.register("maxManager")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan batas"
        />
      </form>
    </FormDialog>
  );
}

export function PromoDialog({
  promo,
  projects,
}: {
  promo?: Promo;
  projects: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): PromoInput => ({
    id: promo?.id ?? null,
    name: promo?.name ?? "",
    kind: promo?.kind ?? "nominal",
    value: promo
      ? String(promo.kind === "nominal" ? (promo.amount ?? "") : (promo.percent ?? ""))
      : "",
    projectId: promo?.projectId ?? null,
    startsOn: promo?.startsOn ?? todayWib(),
    endsOn: promo?.endsOn ?? todayWib(),
    isActive: promo?.isActive ?? true,
  });
  const form = useForm<PromoInput>({ resolver: zodResolver(promoSchema), defaultValues: values() });
  const kind = useWatch({ control: form.control, name: "kind" });
  const { execute, isExecuting, result, reset } = useAction(savePromoAction, {
    onSuccess() {
      setOpen(false);
      toast.success(promo ? "Promo diperbarui." : "Promo ditambahkan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = promo ? `Ubah promo ${promo.name}` : "Tambah promo";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(values());
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Promo yang aktif bisa dipilih marketing saat mengajukan diskon."
      icon={PercentSquareIcon}
      busy={isExecuting}
      trigger={
        promo ? (
          <Button type="button" size="sm" variant="outline" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PercentSquareIcon} size={16} />
            Tambah promo
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Promo"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <TextField label="Nama promo" error={errors.name?.message} {...form.register("name")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="kind"
            render={({ field }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`jenis-promo-${promo?.id ?? "baru"}`}>Jenis potongan</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id={`jenis-promo-${promo?.id ?? "baru"}`}
                    className="h-11 w-full rounded-md px-3"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="nominal" className="min-h-10">
                      Nominal rupiah
                    </SelectItem>
                    <SelectItem value="persen" className="min-h-10">
                      Persen harga
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          <TextField
            label={kind === "persen" ? "Potongan (%)" : "Potongan (Rp)"}
            inputMode="decimal"
            error={errors.value?.message}
            {...form.register("value")}
          />
        </div>
        <Controller
          control={form.control}
          name="projectId"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`proyek-promo-${promo?.id ?? "baru"}`}>Berlaku untuk</Label>
              <Select
                value={field.value ?? "semua"}
                onValueChange={(value) => {
                  field.onChange(value === "semua" ? null : value);
                }}
              >
                <SelectTrigger
                  id={`proyek-promo-${promo?.id ?? "baru"}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="semua" className="min-h-10">
                    Semua proyek
                  </SelectItem>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id} className="min-h-10">
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Mulai"
            type="date"
            error={errors.startsOn?.message}
            {...form.register("startsOn")}
          />
          <TextField
            label="Berakhir"
            type="date"
            error={errors.endsOn?.message}
            {...form.register("endsOn")}
          />
        </div>
        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id={`promo-aktif-${promo?.id ?? "baru"}`}
                checked={field.value}
                onCheckedChange={(value) => {
                  field.onChange(value === true);
                }}
              />
              <Label htmlFor={`promo-aktif-${promo?.id ?? "baru"}`}>Promo aktif</Label>
            </div>
          )}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan promo"
        />
      </form>
    </FormDialog>
  );
}
