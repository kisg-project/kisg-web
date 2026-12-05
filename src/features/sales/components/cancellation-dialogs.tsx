"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  MoneySend01Icon,
  Settings02Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  recordRefundAction,
  requestCancellationAction,
  saveCancellationRulesAction,
} from "../actions";
import type { CancellationRules } from "../queries";
import {
  cancellationRequestSchema,
  cancellationRulesSchema,
  PROOF_MAX_BYTES,
  type CancellationRequestInput,
  type CancellationRulesInput,
} from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal")
    ? "/portal/crm/booking/bukti"
    : "/crm/booking/bukti";
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function CancellationRequestDialog({ dealId, code }: { dealId: string; code: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<CancellationRequestInput>({
    resolver: zodResolver(cancellationRequestSchema),
    defaultValues: { dealId, reason: "" },
  });
  const { execute, isExecuting, result, reset } = useAction(requestCancellationAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pembatalan diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const title = `Ajukan pembatalan ${code}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset({ dealId, reason: "" });
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Refund dihitung otomatis dari pembayaran dan aturan pembatalan owner."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="danger-outline" aria-label={title}>
          <Icon icon={Cancel01Icon} size={16} />
          Ajukan pembatalan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Pembatalan booking"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`alasan-batal-${dealId}`}>Alasan pembatalan</Label>
          <Textarea
            id={`alasan-batal-${dealId}`}
            rows={3}
            maxLength={500}
            aria-invalid={form.formState.errors.reason ? true : undefined}
            {...form.register("reason")}
          />
          {form.formState.errors.reason?.message ? (
            <p className="text-sm text-destructive">{form.formState.errors.reason.message}</p>
          ) : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          tone="danger"
          saveLabel="Ajukan pembatalan"
          busyLabel="Mengajukan"
        />
      </form>
    </FormDialog>
  );
}

export function CancellationRulesDialog({ rules }: { rules: CancellationRules }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): CancellationRulesInput => ({
    feeForfeit: rules.feeForfeit ?? false,
    penaltyBooking: rules.penaltyBooking === null ? "" : String(rules.penaltyBooking),
    penaltySpr: rules.penaltySpr === null ? "" : String(rules.penaltySpr),
    penaltyPpjb: rules.penaltyPpjb === null ? "" : String(rules.penaltyPpjb),
  });
  const form = useForm<CancellationRulesInput>({
    resolver: zodResolver(cancellationRulesSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveCancellationRulesAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Aturan pembatalan tersimpan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const empty = rules.feeForfeit === null;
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
      title="Aturan pembatalan"
      description="Penalti dihitung dari pembayaran yang sudah diterima, setelah booking fee hangus."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={empty ? "default" : "outline"}>
          <Icon icon={Settings02Icon} size={18} />
          Aturan pembatalan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan pembatalan"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="feeForfeit"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id="booking-fee-hangus"
                checked={field.value}
                onCheckedChange={(value) => {
                  field.onChange(value === true);
                }}
              />
              <Label htmlFor="booking-fee-hangus">Booking fee hangus saat batal</Label>
            </div>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Penalti tahap booking (%)"
            inputMode="decimal"
            error={errors.penaltyBooking?.message}
            {...form.register("penaltyBooking")}
          />
          <TextField
            label="Penalti tahap SPR (%)"
            inputMode="decimal"
            error={errors.penaltySpr?.message}
            {...form.register("penaltySpr")}
          />
          <TextField
            label="Penalti tahap PPJB (%)"
            inputMode="decimal"
            error={errors.penaltyPpjb?.message}
            {...form.register("penaltyPpjb")}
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

export function RefundDialog({
  dealId,
  requestId,
  amount,
}: {
  dealId: string;
  requestId: string;
  amount: number;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(recordRefundAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Refund tercatat.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    if (!paidOn) {
      setProblem("Isi tanggal transfer.");
      return;
    }
    if (!file) {
      setProblem("Unggah bukti transfer refund dulu.");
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
      body.set("jenis", "refund");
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
      execute({ requestId, paidOn, path: json.path });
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
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Catat refund"
      description={`Transfer ${formatRupiah(amount)} ke rekening konsumen.`}
      icon={MoneySend01Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={MoneySend01Icon} size={16} />
          Catat refund
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Refund pembatalan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Tanggal transfer"
          type="date"
          value={paidOn}
          max={todayWib()}
          onChange={(event) => {
            setPaidOn(event.target.value);
          }}
        />
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            tabIndex={-1}
            aria-label="File bukti refund"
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
          saveLabel="Simpan refund"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}
