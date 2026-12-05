"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { Settings02Icon, Upload04Icon, UserSwitchIcon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/format";
import { compressImage } from "@/lib/image";
import { requestBuyerTransferAction, saveNameTransferFeeAction } from "../actions";
import {
  buyerTransferSchema,
  nameTransferFeeSchema,
  PROOF_MAX_BYTES,
  type BuyerTransferInput,
  type BuyerTransferValues,
  type NameTransferFeeInput,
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

async function uploadFeeProof(dealId: string, file: File): Promise<string> {
  const ready =
    file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
  if (ready.size > PROOF_MAX_BYTES) throw new Error("Ukuran bukti maksimal 5 MB.");
  const body = new FormData();
  body.set("booking", dealId);
  body.set("jenis", "alih_nama");
  body.set("file", ready);
  const response = await fetch(uploadUrl(), { method: "POST", body });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    path?: string;
    message?: string;
  } | null;
  if (!response.ok || !json?.ok || !json.path) {
    throw new Error(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
  }
  return json.path;
}

export function BuyerTransferDialog({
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
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const blank = (): BuyerTransferInput => ({
    dealId,
    fullName: "",
    nik: "",
    address: "",
    birthPlace: "",
    birthDate: "",
    occupation: "",
    email: "",
    phone: "",
    reason: "",
    path: null,
  });
  const form = useForm<BuyerTransferInput, unknown, BuyerTransferValues>({
    resolver: zodResolver(buyerTransferSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(requestBuyerTransferAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Alih nama diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const errors = form.formState.errors;
  const title = `Ajukan alih nama ${code}`;
  const submit = async (values: BuyerTransferValues) => {
    setProblem(undefined);
    if (fee > 0 && !file) {
      setProblem("Unggah bukti transfer biaya alih nama dulu.");
      return;
    }
    if (!file) {
      execute({ ...values, path: null });
      return;
    }
    setUploading(true);
    try {
      execute({ ...values, path: await uploadFeeProof(dealId, file) });
    } catch (error) {
      setProblem(
        error instanceof Error && error.message !== "Failed to fetch"
          ? error.message
          : "Bukti gagal diunggah. Periksa koneksi, lalu coba lagi.",
      );
    } finally {
      setUploading(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(blank());
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Data pembeli baru sesuai KTP. SPR dan PPJB dibuat ulang setelah disetujui.${fee > 0 ? ` Biaya alih nama ${formatRupiah(fee)}.` : ""}`}
      icon={UserSwitchIcon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={UserSwitchIcon} size={16} />
          Ajukan alih nama
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Alih nama pembeli"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit(submit)(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama pembeli baru sesuai KTP"
            error={errors.fullName?.message}
            {...form.register("fullName")}
          />
          <TextField
            label="NIK pembeli baru"
            inputMode="numeric"
            error={errors.nik?.message}
            {...form.register("nik")}
          />
        </div>
        <TextField
          label="Alamat sesuai KTP"
          error={errors.address?.message}
          {...form.register("address")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nomor HP pembeli baru"
            inputMode="tel"
            error={errors.phone?.message}
            {...form.register("phone")}
          />
          <TextField
            label="Email (opsional)"
            type="email"
            inputMode="email"
            error={errors.email?.message}
            {...form.register("email")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Tempat lahir (opsional)"
            error={errors.birthPlace?.message}
            {...form.register("birthPlace")}
          />
          <TextField
            label="Tanggal lahir (opsional)"
            type="date"
            error={errors.birthDate?.message}
            {...form.register("birthDate")}
          />
          <TextField
            label="Pekerjaan (opsional)"
            error={errors.occupation?.message}
            {...form.register("occupation")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`alasan-alih-${dealId}`}>Alasan alih nama</Label>
          <Textarea
            id={`alasan-alih-${dealId}`}
            rows={2}
            maxLength={500}
            aria-invalid={errors.reason ? true : undefined}
            {...form.register("reason")}
          />
          {errors.reason?.message ? (
            <p className="text-sm text-destructive">{errors.reason.message}</p>
          ) : null}
        </div>
        {fee > 0 ? (
          <div className="grid gap-1.5">
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
              className="sr-only"
              tabIndex={-1}
              aria-label="File bukti biaya alih nama"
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
              {file ? "Ganti bukti biaya" : "Pilih bukti biaya"}
            </Button>
            {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
          </div>
        ) : null}
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ajukan alih nama"
          busyLabel={uploading ? "Mengunggah" : "Mengajukan"}
        />
      </form>
    </FormDialog>
  );
}

export function NameTransferFeeDialog({ fee }: { fee: number | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): NameTransferFeeInput => ({ fee: fee === null ? "" : String(fee) });
  const form = useForm<NameTransferFeeInput>({
    resolver: zodResolver(nameTransferFeeSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveNameTransferFeeAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Biaya alih nama tersimpan.");
      router.refresh();
    },
  });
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
      title="Biaya alih nama"
      description="Dibayar konsumen sebelum alih nama diajukan. Isi 0 kalau tanpa biaya."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={fee === null ? "default" : "outline"}>
          <Icon icon={Settings02Icon} size={18} />
          Biaya alih nama
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Biaya alih nama"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <TextField
          label="Biaya alih nama (Rp)"
          inputMode="numeric"
          error={form.formState.errors.fee?.message}
          {...form.register("fee")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan biaya"
        />
      </form>
    </FormDialog>
  );
}
