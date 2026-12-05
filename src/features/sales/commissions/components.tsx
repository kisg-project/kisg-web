"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  CheckmarkBadge01Icon,
  MoneySend01Icon,
  PencilEdit01Icon,
  PercentSquareIcon,
  PlusSignIcon,
  RefreshIcon,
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
  approveSalesPayoutAction,
  paySalesPayoutAction,
  recomputeSalesCommissionAction,
  saveSalesSchemeAction,
  setSalesSchemeActiveAction,
} from "./actions";
import type { SalesScheme } from "./queries";
import {
  COMMISSION_PROOF_MAX_BYTES,
  SALES_COMMISSION_ROLE_LABEL,
  SALES_COMMISSION_ROLES,
  SALES_COMMISSION_STAGE_LABEL,
  salesSchemeSchema,
  type SalesCommissionStage,
  type SalesSchemeInput,
  type SalesSchemeValues,
} from "./schemas";

const ALL = "semua";
const BASIS_LABEL = {
  persen: "Persen dari harga jual",
  nominal: "Nominal tetap per unit",
} as const;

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

export function salesSchemeTitle(scheme: SalesScheme): string {
  return `${SALES_COMMISSION_ROLE_LABEL[scheme.role]}, ${scheme.projectName ?? "semua proyek"}${scheme.unitTypeName ? `, tipe ${scheme.unitTypeName}` : ""}`;
}

export function SalesSchemeDialog({
  scheme,
  projects,
  types,
}: {
  scheme?: SalesScheme;
  projects: readonly { id: string; name: string }[];
  types: readonly { id: string; projectId: string; name: string }[];
}) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const blank = (): SalesSchemeInput => ({
    id: scheme?.id,
    role: scheme?.role ?? "marketing",
    projectId: scheme?.projectId ?? null,
    unitTypeId: scheme?.unitTypeId ?? null,
    basis: scheme?.basis ?? "persen",
    rate:
      scheme?.rate !== null && scheme?.rate !== undefined
        ? String(scheme.rate).replace(".", ",")
        : "",
    amount: scheme?.amount ?? "",
    firstShare: scheme?.firstShare ?? 50,
    firstTriggerPercent: scheme?.firstTriggerPercent ?? 10,
    note: scheme?.note ?? "",
  });
  const form = useForm<SalesSchemeInput, unknown, SalesSchemeValues>({
    resolver: zodResolver(salesSchemeSchema),
    defaultValues: blank(),
  });
  const basis = useWatch({ control: form.control, name: "basis" });
  const projectId = useWatch({ control: form.control, name: "projectId" });
  const { execute, isExecuting, result, reset } = useAction(saveSalesSchemeAction, {
    onSuccess() {
      setOpen(false);
      toast.success(scheme ? "Skema komisi tim diperbarui." : "Skema komisi tim ditambahkan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = scheme ? `Ubah skema ${salesSchemeTitle(scheme)}` : "Tambah skema komisi tim";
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
      description="Dihitung dari harga akhir saat SPR disetujui."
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
        aria-label="Skema komisi tim"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Choice
              id={`${uid}-penerima`}
              label="Penerima"
              value={field.value}
              disabled={Boolean(scheme)}
              onChange={field.onChange}
            >
              {SALES_COMMISSION_ROLES.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {SALES_COMMISSION_ROLE_LABEL[item]}
                </SelectItem>
              ))}
            </Choice>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="projectId"
            render={({ field }) => (
              <Choice
                id={`${uid}-proyek`}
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
                id={`${uid}-tipe`}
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
              id={`${uid}-dasar`}
              label="Dasar komisi"
              value={field.value}
              onChange={field.onChange}
            >
              {(["persen", "nominal"] as const).map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {BASIS_LABEL[item]}
                </SelectItem>
              ))}
            </Choice>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-3">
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
            label="Termin uang muka (%)"
            inputMode="numeric"
            hint="Sisanya cair saat akad."
            error={errors.firstShare?.message}
            {...form.register("firstShare")}
          />
          <TextField
            label="Cair setelah konsumen bayar (%)"
            inputMode="numeric"
            hint="Dari harga akhir."
            error={errors.firstTriggerPercent?.message}
            {...form.register("firstTriggerPercent")}
          />
        </div>
        <TextField
          label="Catatan (opsional)"
          error={errors.note?.message}
          {...form.register("note")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan skema"
        />
      </form>
    </FormDialog>
  );
}

export function SalesSchemeActiveButton({ scheme }: { scheme: SalesScheme }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const turnOff = scheme.isActive;
  const label = salesSchemeTitle(scheme);
  const { execute, isExecuting, result, reset } = useAction(setSalesSchemeActiveAction, {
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
          ? "Komisi yang sudah dihitung tetap. SPR berikutnya memakai skema lain."
          : "SPR berikutnya dan komisi yang belum punya skema memakai skema ini."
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

export function RecomputeSalesCommissionButton({
  commissionId,
  label,
}: {
  commissionId: string;
  label: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(recomputeSalesCommissionAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Komisi dihitung ulang.");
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
      icon={RefreshIcon}
      title={`Hitung ulang komisi ${label}?`}
      description="Komisi dan termin dihitung dari skema aktif saat ini."
      confirmLabel="Ya, hitung ulang"
      busyLabel="Menghitung"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ commissionId });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Hitung ulang komisi ${label}`}
        >
          <Icon icon={RefreshIcon} size={16} />
          Hitung ulang
        </Button>
      }
    />
  );
}

export function ApproveSalesPayoutButton({
  payoutId,
  label,
  stage,
}: {
  payoutId: string;
  label: string;
  stage: SalesCommissionStage;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(approveSalesPayoutAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Termin disetujui.");
      router.refresh();
    },
  });
  const name = `${SALES_COMMISSION_STAGE_LABEL[stage].toLowerCase()} ${label}`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      icon={CheckmarkBadge01Icon}
      title={`Setujui ${name}?`}
      description="Keuangan bisa mentransfer setelah disetujui."
      confirmLabel="Ya, setujui"
      busyLabel="Menyetujui"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ payoutId });
      }}
      trigger={
        <Button type="button" size="sm" aria-label={`Setujui ${name}`}>
          <Icon icon={CheckmarkBadge01Icon} size={16} />
          Setujui
        </Button>
      }
    />
  );
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function PaySalesPayoutDialog({
  payoutId,
  dealId,
  label,
  stage,
  amount,
}: {
  payoutId: string;
  dealId: string;
  label: string;
  stage: SalesCommissionStage;
  amount: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(paySalesPayoutAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pembayaran komisi tercatat.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const title = `Catat transfer ${SALES_COMMISSION_STAGE_LABEL[stage].toLowerCase()} ${label}`;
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
      if (ready.size > COMMISSION_PROOF_MAX_BYTES) {
        setProblem("Ukuran bukti maksimal 5 MB.");
        return;
      }
      const body = new FormData();
      body.set("booking", dealId);
      body.set("jenis", "komisi");
      body.set("file", ready);
      const response = await fetch("/portal/crm/booking/bukti", { method: "POST", body });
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
      description={`Transfer ${amount} ke rekening karyawan, lalu catat buktinya.`}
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
