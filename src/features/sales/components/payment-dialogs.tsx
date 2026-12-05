"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Calendar03Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Settings02Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/config/sales";
import { formatRupiah } from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  createScheduleAction,
  savePaymentRulesAction,
  submitCustomerPaymentAction,
  verifyCustomerPaymentAction,
} from "../actions";
import type { PaymentRules } from "../queries";
import {
  paymentRulesSchema,
  PROOF_MAX_BYTES,
  scheduleSchema,
  type PaymentRulesInput,
  type ScheduleInput,
  type ScheduleValues,
} from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function todayWib(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal")
    ? "/portal/crm/booking/bukti"
    : "/crm/booking/bukti";
}

export function ScheduleDialog({
  dealId,
  method,
  price,
  bookingFee,
  rules,
  regenerate,
}: {
  dealId: string;
  method: PaymentMethod;
  price: number;
  bookingFee: number;
  rules: PaymentRules;
  regenerate: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const minDp = Math.ceil((price * rules.dpMinPercent) / 100);
  const needsDp = method === "kpr" || method === "inhouse";
  const needsMonths = method === "cash_bertahap" || method === "inhouse";
  const maxMonths = method === "inhouse" ? rules.maxInhouseMonths : rules.maxCashBertahapMonths;
  const blank = (): ScheduleInput => ({
    dealId,
    downPayment: needsDp ? Math.max(minDp, bookingFee) : 0,
    months: needsMonths ? Math.min(12, maxMonths) : 1,
    start: todayWib(method === "cash_keras" ? rules.cashKerasDays : 30),
  });
  const form = useForm<ScheduleInput, unknown, ScheduleValues>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(createScheduleAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(`Jadwal bayar dibuat, ${String(data.count)} tagihan.`);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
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
      title={regenerate ? "Ubah jadwal bayar" : "Buat jadwal bayar"}
      description={`${PAYMENT_METHOD_LABEL[method]}, harga ${formatRupiah(price)}, booking fee ${formatRupiah(bookingFee)} sudah dibayar.`}
      icon={Calendar03Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={regenerate ? "outline" : "default"}>
          <Icon icon={Calendar03Icon} size={16} />
          {regenerate ? "Ubah jadwal" : "Buat jadwal bayar"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Jadwal bayar"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        {needsDp ? (
          <TextField
            label="Uang muka total, termasuk booking fee (Rp)"
            inputMode="numeric"
            hint={`Minimal ${String(rules.dpMinPercent).replace(".", ",")}%, ${formatRupiah(minDp)}.`}
            error={errors.downPayment?.message}
            {...form.register("downPayment")}
          />
        ) : null}
        {needsMonths ? (
          <TextField
            label="Jumlah angsuran (bulan)"
            inputMode="numeric"
            hint={`Maksimal ${String(maxMonths)} bulan.`}
            error={errors.months?.message}
            {...form.register("months")}
          />
        ) : null}
        <TextField
          label={method === "cash_keras" ? "Jatuh tempo pelunasan" : "Jatuh tempo pertama"}
          type="date"
          min={todayWib()}
          error={errors.start?.message}
          {...form.register("start")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan jadwal"
        />
      </form>
    </FormDialog>
  );
}

export function CustomerPaymentDialog({
  dealId,
  scheduleId,
  label,
  remaining,
}: {
  dealId: string;
  scheduleId: string;
  label: string;
  remaining: number;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(submitCustomerPaymentAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Bukti bayar terkirim ke keuangan.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    const value = Number(amount.replace(/\D/g, ""));
    if (!Number.isInteger(value) || value <= 0) {
      setProblem("Isi nominal pembayaran.");
      return;
    }
    if (value > remaining) {
      setProblem(`Nominal melebihi sisa tagihan ${formatRupiah(remaining)}.`);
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
      body.set("booking", dealId);
      body.set("jenis", "bayar");
      body.set("file", ready);
      const response = await fetch(uploadUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path) {
        setProblem(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
        return;
      }
      execute({ scheduleId, amount: value, paidOn, path: json.path });
    } catch {
      setProblem("Bukti gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  const title = `Catat bayar ${label}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAmount(String(remaining));
          setPaidOn(todayWib());
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Sisa tagihan ${formatRupiah(remaining)}.`}
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={Upload04Icon} size={16} />
          Catat bayar
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Bukti bayar konsumen"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nominal (Rp)"
            inputMode="numeric"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
            }}
          />
          <TextField
            label="Tanggal transfer"
            type="date"
            value={paidOn}
            max={todayWib()}
            onChange={(event) => {
              setPaidOn(event.target.value);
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
            aria-label="File bukti bayar"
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
          saveLabel="Kirim bukti"
          busyLabel={uploading ? "Mengunggah" : "Mengirim"}
        />
      </form>
    </FormDialog>
  );
}

export function VerifyPaymentButtons({ paymentId, label }: { paymentId: string; label: string }) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const accept = useAction(verifyCustomerPaymentAction, {
    onSuccess() {
      setAccepting(false);
      toast.success("Pembayaran diterima.");
      router.refresh();
    },
  });
  const reject = useAction(verifyCustomerPaymentAction, {
    onSuccess() {
      setRejecting(false);
      toast.success("Bukti bayar ditolak.");
      router.refresh();
    },
  });
  const rejectError =
    reject.result.validationErrors?.reason?._errors?.[0] ?? reject.result.serverError;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <FormDialog
        open={rejecting}
        onOpenChange={(next) => {
          if (next) {
            setReason("");
            reject.reset();
          }
          setRejecting(next);
        }}
        title={`Tolak bukti bayar ${label}?`}
        description="Marketing diminta mengirim bukti baru."
        icon={Cancel01Icon}
        tone="danger"
        busy={reject.isExecuting}
        trigger={
          <Button
            type="button"
            size="sm"
            variant="danger-outline"
            aria-label={`Tolak bukti bayar ${label}`}
          >
            Tolak
          </Button>
        }
      >
        <form
          noValidate
          aria-label="Tolak bukti bayar"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            reject.execute({ paymentId, accept: false, reason });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`tolak-bayar-${paymentId}`}>Alasan</Label>
            <Textarea
              id={`tolak-bayar-${paymentId}`}
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </div>
          <ServerError message={rejectError} />
          <FormDialogFooter
            busy={reject.isExecuting}
            onCancel={() => {
              setRejecting(false);
            }}
            tone="danger"
            saveLabel="Tolak bukti"
            busyLabel="Menolak"
          />
        </form>
      </FormDialog>
      <ConfirmDialog
        open={accepting}
        onOpenChange={(next) => {
          accept.reset();
          setAccepting(next);
        }}
        icon={CheckmarkBadge01Icon}
        title={`Terima pembayaran ${label}?`}
        description="Pastikan dana sudah masuk ke rekening perusahaan."
        confirmLabel="Ya, terima"
        busyLabel="Menyimpan"
        busy={accept.isExecuting}
        error={accept.result.serverError}
        onConfirm={() => {
          accept.execute({ paymentId, accept: true });
        }}
        trigger={
          <Button type="button" size="sm" aria-label={`Terima pembayaran ${label}`}>
            <Icon icon={CheckmarkBadge01Icon} size={16} />
            Terima
          </Button>
        }
      />
    </div>
  );
}

export function PaymentRulesDialog({ rules }: { rules: PaymentRules }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<PaymentRulesInput>({
    resolver: zodResolver(paymentRulesSchema),
    defaultValues: rules,
  });
  const { execute, isExecuting, result, reset } = useAction(savePaymentRulesAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Aturan pembayaran tersimpan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(rules);
          reset();
        }
        setOpen(next);
      }}
      title="Aturan pembayaran"
      description="Batas uang muka, tenor, dan rasio cicilan untuk jadwal bayar dan analisa konsumen."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={18} />
          Aturan bayar
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan pembayaran"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="DP minimal KPR dan inhouse (%)"
            inputMode="decimal"
            error={errors.dpMinPercent?.message}
            {...form.register("dpMinPercent")}
          />
          <TextField
            label="Batas pelunasan cash keras (hari)"
            inputMode="numeric"
            error={errors.cashKerasDays?.message}
            {...form.register("cashKerasDays")}
          />
          <TextField
            label="Tenor cash bertahap maksimal (bulan)"
            inputMode="numeric"
            error={errors.maxCashBertahapMonths?.message}
            {...form.register("maxCashBertahapMonths")}
          />
          <TextField
            label="Tenor inhouse maksimal (bulan)"
            inputMode="numeric"
            error={errors.maxInhouseMonths?.message}
            {...form.register("maxInhouseMonths")}
          />
          <TextField
            label="Rasio cicilan maksimal analisa (%)"
            inputMode="decimal"
            error={errors.analysisMaxRatio?.message}
            {...form.register("analysisMaxRatio")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan aturan"
        />
      </form>
    </FormDialog>
  );
}
