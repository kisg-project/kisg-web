"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  CheckmarkBadge01Icon,
  Coins01Icon,
  MoneySend01Icon,
  PencilEdit01Icon,
  PercentSquareIcon,
  PlusSignIcon,
  Upload04Icon,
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
import { compressImage } from "@/lib/image";
import {
  approvePayoutAction,
  payPayoutAction,
  priceCommissionAction,
  saveCommissionSchemeAction,
  savePphSettingsAction,
  setSchemeActiveAction,
} from "../actions";
import type { CommissionScheme } from "../queries";
import {
  COMMISSION_BASES,
  COMMISSION_BASIS_LABEL,
  COMMISSION_STAGE_LABEL,
  PROOF_MAX_BYTES,
  commissionSchemeSchema,
  pphSettingsSchema,
  priceCommissionSchema,
  type CommissionSchemeInput,
  type CommissionSchemeValues,
  type CommissionStage,
  type PphSettingsInput,
  type PriceCommissionInput,
  type PriceCommissionValues,
} from "../schemas";

const ALL = "semua";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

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

export function SchemeDialog({
  scheme,
  projects,
  types,
}: {
  scheme?: CommissionScheme;
  projects: readonly { id: string; name: string }[];
  types: readonly { id: string; projectId: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): CommissionSchemeInput => ({
    id: scheme?.id,
    projectId: scheme?.projectId ?? null,
    unitTypeId: scheme?.unitTypeId ?? null,
    basis: scheme?.basis ?? "persen",
    rate: scheme?.rate ?? undefined,
    amount: scheme?.amount ?? undefined,
    bookingShare: scheme?.bookingShare ?? 50,
    note: scheme?.note ?? "",
  });
  const form = useForm<CommissionSchemeInput, unknown, CommissionSchemeValues>({
    resolver: zodResolver(commissionSchemeSchema),
    defaultValues: blank(),
  });
  const basis = useWatch({ control: form.control, name: "basis" });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const { execute, isExecuting, result, reset } = useAction(saveCommissionSchemeAction, {
    onSuccess() {
      setOpen(false);
      toast.success(scheme ? "Skema komisi diperbarui." : "Skema komisi ditambahkan.");
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  const title = scheme
    ? `Ubah skema ${scheme.projectName ?? "semua proyek"}${scheme.unitTypeName ? `, tipe ${scheme.unitTypeName}` : ""}`
    : "Tambah skema komisi";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank());
        setOpen(next);
      }}
      title={title}
      description="Komisi dibagi dua termin: saat booking dan saat akad."
      icon={scheme ? PencilEdit01Icon : PercentSquareIcon}
      busy={isExecuting}
      trigger={
        scheme ? (
          <Button type="button" size="sm" variant="ghost" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PlusSignIcon} size={18} />
            Tambah skema
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Skema komisi"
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
            render={({ field }) => (
              <Choice
                id="skema-proyek"
                label="Proyek"
                value={field.value ?? ALL}
                disabled={Boolean(scheme)}
                onChange={(value) => {
                  field.onChange(value === ALL ? null : value);
                  form.setValue("unitTypeId", null);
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
          <Controller
            control={form.control}
            name="unitTypeId"
            render={({ field, fieldState }) => (
              <Choice
                id="skema-tipe"
                label="Tipe"
                value={field.value ?? ALL}
                disabled={Boolean(scheme) || !projectId}
                error={fieldState.error?.message}
                onChange={(value) => {
                  field.onChange(value === ALL ? null : value);
                }}
              >
                <SelectItem value={ALL} className="min-h-10">
                  Semua tipe
                </SelectItem>
                {types
                  .filter((item) => item.projectId === projectId)
                  .map((item) => (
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
          name="basis"
          render={({ field }) => (
            <Choice
              id="skema-dasar"
              label="Dasar komisi"
              value={field.value}
              onChange={field.onChange}
            >
              {COMMISSION_BASES.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {COMMISSION_BASIS_LABEL[item]}
                </SelectItem>
              ))}
            </Choice>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {basis === "persen" ? (
            <TextField
              label="Komisi (%)"
              inputMode="decimal"
              error={errors.rate?.message}
              {...form.register("rate")}
            />
          ) : (
            <TextField
              label="Komisi per unit (Rp)"
              inputMode="numeric"
              error={errors.amount?.message}
              {...form.register("amount")}
            />
          )}
          <TextField
            label="Termin booking (%)"
            inputMode="numeric"
            hint="Sisanya dibayar saat akad."
            error={errors.bookingShare?.message}
            {...form.register("bookingShare")}
          />
        </div>
        <TextField
          label="Catatan (opsional)"
          error={errors.note?.message}
          {...form.register("note")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan skema" />
      </form>
    </FormDialog>
  );
}

export function SchemeActiveButton({ scheme, label }: { scheme: CommissionScheme; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const turnOff = scheme.isActive;
  const { execute, isExecuting, result, reset } = useAction(setSchemeActiveAction, {
    onSuccess() {
      setOpen(false);
      toast.success(turnOff ? "Skema dinonaktifkan." : "Skema aktif lagi.");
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
      tone={turnOff ? "danger" : "primary"}
      title={turnOff ? `Nonaktifkan skema ${label}?` : `Aktifkan skema ${label}?`}
      description={
        turnOff
          ? "Komisi yang sudah berjalan tetap memakai skema ini. Closing baru memakai skema lain."
          : "Closing baru di proyek ini memakai skema ini."
      }
      confirmLabel={turnOff ? "Ya, nonaktifkan" : "Ya, aktifkan"}
      busyLabel="Menyimpan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ schemeId: scheme.id, active: !turnOff });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          variant={turnOff ? "danger-outline" : "outline"}
          aria-label={turnOff ? `Nonaktifkan skema ${label}` : `Aktifkan skema ${label}`}
        >
          {turnOff ? "Nonaktifkan" : "Aktifkan"}
        </Button>
      }
    />
  );
}

export function PphSettingsDialog({ rates }: { rates: PphSettingsInput }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<PphSettingsInput>({
    resolver: zodResolver(pphSettingsSchema),
    defaultValues: rates,
  });
  const { execute, isExecuting, result, reset } = useAction(savePphSettingsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Tarif PPh tersimpan.");
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(rates);
        setOpen(next);
      }}
      title="Tarif PPh komisi"
      description="Dipotong dari setiap termin komisi agen. Sesuaikan dengan konsultan pajak."
      icon={Coins01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Coins01Icon} size={18} />
          Tarif PPh
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Tarif PPh komisi"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Perorangan ber-NPWP (%)"
            inputMode="decimal"
            error={errors.individual?.message}
            {...form.register("individual")}
          />
          <TextField
            label="Perorangan tanpa NPWP (%)"
            inputMode="decimal"
            error={errors.individualNoNpwp?.message}
            {...form.register("individualNoNpwp")}
          />
          <TextField
            label="Kantor agen ber-NPWP (%)"
            inputMode="decimal"
            error={errors.company?.message}
            {...form.register("company")}
          />
          <TextField
            label="Kantor agen tanpa NPWP (%)"
            inputMode="decimal"
            error={errors.companyNoNpwp?.message}
            {...form.register("companyNoNpwp")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan tarif" />
      </form>
    </FormDialog>
  );
}

export function PriceCommissionDialog({
  commissionId,
  label,
  salePrice,
  unitCode,
}: {
  commissionId: string;
  label: string;
  salePrice: number | null;
  unitCode: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): PriceCommissionInput => ({
    commissionId,
    salePrice: salePrice ?? "",
    unitCode: unitCode ?? "",
  });
  const form = useForm<PriceCommissionInput, unknown, PriceCommissionValues>({
    resolver: zodResolver(priceCommissionSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(priceCommissionAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Komisi dihitung.");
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
      title={`Harga jual ${label}`}
      description="Komisi, termin, dan PPh dihitung dari harga ini."
      icon={Coins01Icon}
      busy={isExecuting}
      trigger={
        <Button
          type="button"
          size="sm"
          variant={salePrice ? "outline" : "default"}
          aria-label={`${salePrice ? "Ubah harga" : "Tetapkan harga"} jual ${label}`}
        >
          <Icon icon={Coins01Icon} size={16} />
          {salePrice ? "Ubah harga" : "Tetapkan harga"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Harga jual"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Harga jual (Rp)"
            inputMode="numeric"
            error={form.formState.errors.salePrice?.message}
            {...form.register("salePrice")}
          />
          <TextField
            label="Kode unit (opsional)"
            error={form.formState.errors.unitCode?.message}
            {...form.register("unitCode")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Hitung komisi" />
      </form>
    </FormDialog>
  );
}

export function ApprovePayoutButton({
  payoutId,
  label,
  stage,
}: {
  payoutId: string;
  label: string;
  stage: CommissionStage;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(approvePayoutAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Termin disetujui.");
      router.refresh();
    },
  });
  const title = `Setujui ${COMMISSION_STAGE_LABEL[stage].toLowerCase()} ${label}?`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      icon={CheckmarkBadge01Icon}
      title={title}
      description="Keuangan bisa mentransfer setelah disetujui."
      confirmLabel="Ya, setujui"
      busyLabel="Menyetujui"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ payoutId });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          aria-label={`Setujui ${COMMISSION_STAGE_LABEL[stage].toLowerCase()} ${label}`}
        >
          <Icon icon={CheckmarkBadge01Icon} size={16} />
          Setujui
        </Button>
      }
    />
  );
}

const PROOF_URL = "komisi-agen/bukti";

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function PayPayoutDialog({
  payoutId,
  label,
  stage,
  net,
}: {
  payoutId: string;
  label: string;
  stage: CommissionStage;
  net: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(payPayoutAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pembayaran komisi tercatat.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const title = `Catat transfer ${COMMISSION_STAGE_LABEL[stage].toLowerCase()} ${label}`;
  const submit = async () => {
    setProblem(undefined);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
      setProblem("Isi tanggal transfer.");
      return;
    }
    if (!file) {
      setProblem("Unggah bukti transfer dulu.");
      return;
    }
    setUploading(true);
    try {
      const ready =
        file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
      if (ready.size > PROOF_MAX_BYTES) {
        setProblem("Ukuran bukti maksimal 5 MB.");
        return;
      }
      const body = new FormData();
      body.set("termin", payoutId);
      body.set("file", ready);
      const response = await fetch(PROOF_URL, { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path) {
        setProblem(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
        return;
      }
      execute({ payoutId, paidOn, transferRef, proofPath: json.path });
    } catch {
      setProblem("Bukti gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPaidOn(todayWib());
          setTransferRef("");
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Transfer ${net} ke rekening agen, lalu catat buktinya.`}
      icon={MoneySend01Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={MoneySend01Icon} size={16} />
          Catat transfer
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Bukti transfer komisi"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal transfer"
            type="date"
            value={paidOn}
            max={todayWib()}
            onChange={(event) => {
              setPaidOn(event.target.value);
            }}
          />
          <TextField
            label="Nomor referensi (opsional)"
            value={transferRef}
            maxLength={80}
            onChange={(event) => {
              setTransferRef(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            tabIndex={-1}
            aria-label="File bukti transfer"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={() => input.current?.click()}
          >
            <Icon icon={Upload04Icon} size={16} />
            {file ? "Ganti bukti" : "Pilih bukti transfer"}
          </Button>
          {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan pembayaran"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}
