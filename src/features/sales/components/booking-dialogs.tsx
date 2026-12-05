"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Agreement01Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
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
import { Textarea } from "@/components/ui/textarea";
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/config/sales";
import { formatRupiah } from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  bookUnitAction,
  cancelBookingAction,
  submitBookingProofAction,
  verifyBookingAction,
} from "../actions";
import {
  bookUnitSchema,
  cancelBookingSchema,
  PROOF_MAX_BYTES,
  type BookUnitInput,
  type BookUnitValues,
  type CancelBookingInput,
} from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function proofUrl(): string {
  return window.location.pathname.startsWith("/portal")
    ? "/portal/crm/booking/bukti"
    : "/crm/booking/bukti";
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function BookUnitDialog({
  unit,
  leads,
  bookingFee,
  proofHours,
}: {
  unit: { id: string; code: string; price: number | null };
  leads: readonly { id: string; name: string }[];
  bookingFee: number;
  proofHours: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): BookUnitInput => ({
    unitId: unit.id,
    leadId: "",
    method: "kpr",
    note: "",
  });
  const form = useForm<BookUnitInput, unknown, BookUnitValues>({
    resolver: zodResolver(bookUnitSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(bookUnitAction, {
    onSuccess() {
      setOpen(false);
      toast.success(
        `Unit ${unit.code} dibooking. Kirim bukti booking fee dalam ${String(proofHours)} jam.`,
      );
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
        if (next) form.reset(blank());
        setOpen(next);
      }}
      title={`Booking unit ${unit.code}`}
      description={`Harga ${unit.price ? formatRupiah(unit.price) : "-"}, booking fee ${formatRupiah(bookingFee)}. Unit langsung terkunci untuk lead ini.`}
      icon={Agreement01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" aria-label={`Booking unit ${unit.code}`}>
          <Icon icon={Agreement01Icon} size={16} />
          Booking
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Booking unit"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="leadId"
          render={({ field, fieldState }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`booking-lead-${unit.id}`}>Pembeli</Label>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`booking-lead-${unit.id}`}
                  className="h-11 w-full rounded-md px-3"
                  aria-invalid={fieldState.error ? true : undefined}
                >
                  <SelectValue placeholder="Pilih lead" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {leads.map((lead) => (
                    <SelectItem key={lead.id} value={lead.id} className="min-h-10">
                      {lead.name}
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
        <Controller
          control={form.control}
          name="method"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`booking-cara-${unit.id}`}>Cara bayar</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`booking-cara-${unit.id}`}
                  className="h-11 w-full rounded-md px-3"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {PAYMENT_METHODS.map((item) => (
                    <SelectItem key={item} value={item} className="min-h-10">
                      {PAYMENT_METHOD_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <div className="grid gap-1.5">
          <Label htmlFor={`booking-catatan-${unit.id}`}>Catatan (opsional)</Label>
          <Textarea
            id={`booking-catatan-${unit.id}`}
            rows={2}
            maxLength={500}
            {...form.register("note")}
          />
          {errors.note?.message ? (
            <p className="text-sm text-destructive">{errors.note.message}</p>
          ) : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={close}
          saveLabel="Buat booking"
          busyLabel="Membooking"
        />
      </form>
    </FormDialog>
  );
}

export function BookingProofDialog({
  dealId,
  code,
  fee,
}: {
  dealId: string;
  code: string;
  fee: number;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(submitBookingProofAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Bukti booking terkirim ke keuangan.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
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
      body.set("booking", dealId);
      body.set("file", ready);
      const response = await fetch(proofUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path) {
        setProblem(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
        return;
      }
      execute({ dealId, paidOn, path: json.path });
    } catch {
      setProblem("Bukti gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  const title = `Kirim bukti booking ${code}`;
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
      title={title}
      description={`Bukti transfer booking fee ${formatRupiah(fee)} dari konsumen.`}
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={Upload04Icon} size={16} />
          Kirim bukti
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Bukti booking fee"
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
            aria-label="File bukti booking fee"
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

export function VerifyBookingButtons({ dealId, code }: { dealId: string; code: string }) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const accept = useAction(verifyBookingAction, {
    onSuccess() {
      setAccepting(false);
      toast.success(`Booking fee ${code} diterima.`);
      router.refresh();
    },
  });
  const reject = useAction(verifyBookingAction, {
    onSuccess() {
      setRejecting(false);
      toast.success(`Bukti booking ${code} ditolak.`);
      router.refresh();
    },
  });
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
        title={`Tolak bukti booking ${code}?`}
        description="Marketing diminta mengirim bukti baru."
        icon={Cancel01Icon}
        tone="danger"
        busy={reject.isExecuting}
        trigger={
          <Button
            type="button"
            size="sm"
            variant="danger-outline"
            aria-label={`Tolak bukti booking ${code}`}
          >
            Tolak
          </Button>
        }
      >
        <form
          noValidate
          aria-label="Tolak bukti booking"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            reject.execute({ dealId, accept: false, reason });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`tolak-${dealId}`}>Alasan</Label>
            <Textarea
              id={`tolak-${dealId}`}
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </div>
          {(reject.result.validationErrors?.reason?._errors?.[0] ?? reject.result.serverError) ? (
            <p role="alert" className="text-sm text-destructive">
              {reject.result.validationErrors?.reason?._errors?.[0] ?? reject.result.serverError}
            </p>
          ) : null}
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
        title={`Terima booking fee ${code}?`}
        description="Pastikan dana sudah masuk ke rekening perusahaan."
        confirmLabel="Ya, terima"
        busyLabel="Menyimpan"
        busy={accept.isExecuting}
        error={accept.result.serverError}
        onConfirm={() => {
          accept.execute({ dealId, accept: true });
        }}
        trigger={
          <Button type="button" size="sm" aria-label={`Terima booking fee ${code}`}>
            <Icon icon={CheckmarkBadge01Icon} size={16} />
            Terima
          </Button>
        }
      />
    </div>
  );
}

export function CancelBookingDialog({ dealId, code }: { dealId: string; code: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<CancelBookingInput>({
    resolver: zodResolver(cancelBookingSchema),
    defaultValues: { dealId, reason: "" },
  });
  const { execute, isExecuting, result, reset } = useAction(cancelBookingAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`Booking ${code} dibatalkan. Unit tersedia lagi.`);
      router.refresh();
    },
  });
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
      title={`Batalkan booking ${code}?`}
      description="Unit langsung tersedia lagi untuk marketing lain."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button
          type="button"
          size="sm"
          variant="danger-outline"
          aria-label={`Batalkan booking ${code}`}
        >
          Batalkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Batalkan booking"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`batal-booking-${dealId}`}>Alasan</Label>
          <Textarea
            id={`batal-booking-${dealId}`}
            rows={2}
            maxLength={300}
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
          saveLabel="Batalkan booking"
          busyLabel="Membatalkan"
        />
      </form>
    </FormDialog>
  );
}
