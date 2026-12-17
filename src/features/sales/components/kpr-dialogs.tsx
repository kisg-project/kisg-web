"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  BankIcon,
  MoneyReceive01Icon,
  PencilEdit01Icon,
  Route01Icon,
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
import {
  KPR_DISBURSEMENT_KIND_LABEL,
  KPR_FLOW,
  KPR_STAGE_META,
  type KprStage,
} from "@/config/sales";
import { formatRupiah } from "@/lib/format";
import {
  advanceKprAction,
  createKprAction,
  disburseKprAction,
  saveKprBankAction,
} from "../actions";
import type { KprBank } from "../queries";
import {
  kprAdvanceSchema,
  kprBankSchema,
  kprCreateSchema,
  kprDisburseSchema,
  type KprAdvanceInput,
  type KprBankInput,
  type KprCreateInput,
  type KprCreateValues,
  type KprDisburseInput,
} from "../schemas";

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

export function KprBankDialog({ bank }: { bank?: KprBank }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): KprBankInput => ({
    id: bank?.id ?? null,
    name: bank?.name ?? "",
    branch: bank?.branch ?? "",
    contactName: bank?.contactName ?? "",
    contactPhone: bank?.contactPhone ?? "",
    isActive: bank?.isActive ?? true,
  });
  const form = useForm<KprBankInput>({
    resolver: zodResolver(kprBankSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveKprBankAction, {
    onSuccess() {
      setOpen(false);
      toast.success(bank ? "Bank diperbarui." : "Bank ditambahkan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = bank ? `Ubah bank ${bank.name}` : "Tambah bank mitra";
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
      description="Bank yang bisa dipilih saat mengajukan KPR."
      icon={BankIcon}
      busy={isExecuting}
      trigger={
        bank ? (
          <Button type="button" size="sm" variant="outline" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={BankIcon} size={16} />
            Tambah bank
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Bank mitra KPR"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <TextField label="Nama bank" error={errors.name?.message} {...form.register("name")} />
        <TextField
          label="Cabang (opsional)"
          error={errors.branch?.message}
          {...form.register("branch")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama kontak (opsional)"
            error={errors.contactName?.message}
            {...form.register("contactName")}
          />
          <TextField
            label="Nomor HP kontak (opsional)"
            inputMode="tel"
            error={errors.contactPhone?.message}
            {...form.register("contactPhone")}
          />
        </div>
        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id={`bank-aktif-${bank?.id ?? "baru"}`}
                checked={field.value}
                onCheckedChange={(value) => {
                  field.onChange(value === true);
                }}
              />
              <Label htmlFor={`bank-aktif-${bank?.id ?? "baru"}`}>Bank aktif</Label>
            </div>
          )}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan bank"
        />
      </form>
    </FormDialog>
  );
}

export function KprCreateDialog({
  dealId,
  code,
  price,
  banks,
}: {
  dealId: string;
  code: string;
  price: number;
  banks: readonly KprBank[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): KprCreateInput => ({
    dealId,
    bankId: "",
    amount: String(Math.round(price * 0.9)),
    tenor: "180",
    note: "",
  });
  const form = useForm<KprCreateInput, unknown, KprCreateValues>({
    resolver: zodResolver(kprCreateSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(createKprAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pengajuan KPR dibuat.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const active = banks.filter((bank) => bank.isActive);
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
      title={`Ajukan KPR ${code}`}
      description={`Harga jual ${formatRupiah(price)}.`}
      icon={BankIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={BankIcon} size={16} />
          Ajukan ke bank
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Pengajuan KPR"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="bankId"
          render={({ field, fieldState }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`kpr-bank-${dealId}`}>Bank</Label>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`kpr-bank-${dealId}`}
                  className="h-11 w-full rounded-md px-3"
                  aria-invalid={fieldState.error ? true : undefined}
                >
                  <SelectValue
                    placeholder={active.length ? "Pilih bank" : "Belum ada bank mitra"}
                  />
                </SelectTrigger>
                <SelectContent position="popper">
                  {active.map((bank) => (
                    <SelectItem key={bank.id} value={bank.id} className="min-h-10">
                      {bank.branch ? `${bank.name}, ${bank.branch}` : bank.name}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Plafon pengajuan (Rp)"
            inputMode="numeric"
            error={errors.amount?.message}
            {...form.register("amount")}
          />
          <TextField
            label="Tenor (bulan)"
            inputMode="numeric"
            error={errors.tenor?.message}
            {...form.register("tenor")}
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
          saveLabel="Ajukan KPR"
        />
      </form>
    </FormDialog>
  );
}

export function KprAdvanceDialog({
  applicationId,
  bankName,
  stage,
}: {
  applicationId: string;
  bankName: string;
  stage: KprStage;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const index = (KPR_FLOW as readonly KprStage[]).indexOf(stage);
  const next = KPR_FLOW[index + 1];
  const choices: KprStage[] = [...(next ? [next] : []), "ditolak", "batal"];
  const blank = (): KprAdvanceInput => ({
    applicationId,
    stage: choices[0] ?? "batal",
    note: "",
    approvedAmount: "",
    sp3kNumber: "",
    sp3kDate: "",
    sp3kValidUntil: "",
    akadDate: "",
  });
  const form = useForm<KprAdvanceInput>({
    resolver: zodResolver(kprAdvanceSchema),
    defaultValues: blank(),
  });
  const chosen = useWatch({ control: form.control, name: "stage" });
  useEffect(() => {
    const current = form.getValues("stage");
    if (current !== next && current !== "ditolak" && current !== "batal") {
      form.setValue("stage", next ?? "batal");
    }
  }, [form, next]);
  const { execute, isExecuting, result, reset } = useAction(advanceKprAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(`Tahap KPR: ${KPR_STAGE_META[data.stage].label}.`);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = `Ubah tahap KPR ${bankName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(value) => {
        if (value) {
          form.reset(blank());
          reset();
        }
        setOpen(value);
      }}
      title={title}
      description={`Sekarang: ${KPR_STAGE_META[stage].label}.`}
      icon={Route01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={Route01Icon} size={16} />
          Ubah tahap
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Tahap KPR"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="stage"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`kpr-tahap-${applicationId}`}>Tahap baru</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`kpr-tahap-${applicationId}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {choices.map((item) => (
                    <SelectItem key={item} value={item} className="min-h-10">
                      {KPR_STAGE_META[item].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        {chosen === "sp3k" ? (
          <>
            <TextField
              label="Plafon disetujui (Rp)"
              inputMode="numeric"
              error={errors.approvedAmount?.message}
              {...form.register("approvedAmount")}
            />
            <TextField
              label="Nomor SP3K"
              error={errors.sp3kNumber?.message}
              {...form.register("sp3kNumber")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Tanggal SP3K"
                type="date"
                max={todayWib()}
                error={errors.sp3kDate?.message}
                {...form.register("sp3kDate")}
              />
              <TextField
                label="Berlaku sampai (opsional)"
                type="date"
                error={errors.sp3kValidUntil?.message}
                {...form.register("sp3kValidUntil")}
              />
            </div>
          </>
        ) : null}
        {chosen === "akad_kredit" ? (
          <TextField
            label="Tanggal akad kredit"
            type="date"
            error={errors.akadDate?.message}
            {...form.register("akadDate")}
          />
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor={`kpr-catatan-${applicationId}`}>
            {chosen === "ditolak" || chosen === "batal" ? "Alasan" : "Catatan (opsional)"}
          </Label>
          <Textarea
            id={`kpr-catatan-${applicationId}`}
            rows={2}
            maxLength={300}
            aria-invalid={errors.note ? true : undefined}
            {...form.register("note")}
          />
          {errors.note ? <p className="text-sm text-destructive">{errors.note.message}</p> : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          tone={chosen === "ditolak" || chosen === "batal" ? "danger" : "primary"}
          saveLabel="Simpan tahap"
        />
      </form>
    </FormDialog>
  );
}

export function KprDisburseDialog({
  applicationId,
  bankName,
  remaining,
}: {
  applicationId: string;
  bankName: string;
  remaining: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): KprDisburseInput => ({
    applicationId,
    kind: "termin",
    label: "",
    amount: String(remaining),
    date: todayWib(),
  });
  const form = useForm<KprDisburseInput>({
    resolver: zodResolver(kprDisburseSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(disburseKprAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pencairan KPR tercatat.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = `Catat pencairan ${bankName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(value) => {
        if (value) {
          form.reset(blank());
          reset();
        }
        setOpen(value);
      }}
      title={title}
      description={`Sisa plafon ${formatRupiah(remaining)}.`}
      icon={MoneyReceive01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={MoneyReceive01Icon} size={16} />
          Catat pencairan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Pencairan KPR"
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
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`kpr-jenis-${applicationId}`}>Jenis</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`kpr-jenis-${applicationId}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {(["termin", "retensi"] as const).map((item) => (
                    <SelectItem key={item} value={item} className="min-h-10">
                      {KPR_DISBURSEMENT_KIND_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <TextField
          label="Keterangan"
          placeholder="Termin progres 50%"
          error={errors.label?.message}
          {...form.register("label")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nominal (Rp)"
            inputMode="numeric"
            error={errors.amount?.message}
            {...form.register("amount")}
          />
          <TextField
            label="Tanggal cair"
            type="date"
            max={todayWib()}
            error={errors.date?.message}
            {...form.register("date")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan pencairan"
        />
      </form>
    </FormDialog>
  );
}
