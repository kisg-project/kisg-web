"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Agreement01Icon,
  Download04Icon,
  Key01Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { recordAkadAction, recordBastSignedAction, recordHandoverAction } from "../actions";
import type { BastDocument } from "../queries";
import {
  akadSchema,
  handoverSchema,
  PROOF_MAX_BYTES,
  type AkadInput,
  type HandoverInput,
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

async function uploadPdf(dealId: string, kind: "ajb" | "bast", file: File): Promise<string> {
  if (file.type !== "application/pdf") throw new Error("File harus PDF.");
  if (file.size > PROOF_MAX_BYTES) throw new Error("Ukuran PDF maksimal 5 MB.");
  const body = new FormData();
  body.set("booking", dealId);
  body.set("jenis", kind);
  body.set("file", file);
  const response = await fetch(uploadUrl(), { method: "POST", body });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    path?: string;
    message?: string;
  } | null;
  if (!response.ok || !json?.ok || !json.path) {
    throw new Error(json?.message ?? "PDF gagal diunggah. Coba lagi.");
  }
  return json.path;
}

function PdfPicker({
  label,
  file,
  onChange,
}: {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-1.5">
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(event) => {
          onChange(event.target.files?.[0] ?? null);
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={() => input.current?.click()}
      >
        <Icon icon={Upload04Icon} size={16} />
        {file ? "Ganti PDF" : label}
      </Button>
      {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
    </div>
  );
}

export function AkadDialog({ dealId, code }: { dealId: string; code: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const blank = (): AkadInput => ({
    dealId,
    akadDate: todayWib(),
    ajbNumber: "",
    ajbDate: todayWib(),
    ppatName: "",
    path: null,
  });
  const form = useForm<AkadInput>({ resolver: zodResolver(akadSchema), defaultValues: blank() });
  const { execute, isExecuting, result, reset } = useAction(recordAkadAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`Akad ${code} tercatat. Unit terjual.`);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const busy = uploading || isExecuting;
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
      title={`Catat akad ${code}`}
      description="Akad jual beli dan akta AJB di notaris atau PPAT."
      icon={Agreement01Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={Agreement01Icon} size={16} />
          Catat akad
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Akad jual beli"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit(async (values) => {
            setProblem(undefined);
            let path: string | null = null;
            if (file) {
              setUploading(true);
              try {
                path = await uploadPdf(dealId, "ajb", file);
              } catch (error) {
                setProblem(error instanceof Error ? error.message : "PDF gagal diunggah.");
                return;
              } finally {
                setUploading(false);
              }
            }
            execute({ ...values, path });
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal akad"
            type="date"
            max={todayWib()}
            error={errors.akadDate?.message}
            {...form.register("akadDate")}
          />
          <TextField
            label="Tanggal AJB"
            type="date"
            max={todayWib()}
            error={errors.ajbDate?.message}
            {...form.register("ajbDate")}
          />
        </div>
        <TextField
          label="Nomor akta AJB"
          error={errors.ajbNumber?.message}
          {...form.register("ajbNumber")}
        />
        <TextField
          label="Notaris atau PPAT"
          error={errors.ppatName?.message}
          {...form.register("ppatName")}
        />
        <PdfPicker label="Pilih scan akta (opsional)" file={file} onChange={setFile} />
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan akad"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}

export function HandoverDialog({ dealId, code }: { dealId: string; code: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): HandoverInput => ({
    dealId,
    date: todayWib(),
    keys: "2",
    meterElectric: "",
    meterWater: "",
    note: "",
  });
  const form = useForm<HandoverInput>({
    resolver: zodResolver(handoverSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(recordHandoverAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(`Serah terima tercatat, ${data.bastNumber}.`);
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
      title={`Serah terima kunci ${code}`}
      description="Nomor BAST dibuat otomatis saat disimpan."
      icon={Key01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={Key01Icon} size={16} />
          Serah terima kunci
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Serah terima kunci"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal serah terima"
            type="date"
            max={todayWib()}
            error={errors.date?.message}
            {...form.register("date")}
          />
          <TextField
            label="Jumlah kunci"
            inputMode="numeric"
            error={errors.keys?.message}
            {...form.register("keys")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Angka meter listrik (opsional)"
            error={errors.meterElectric?.message}
            {...form.register("meterElectric")}
          />
          <TextField
            label="Angka meter air (opsional)"
            error={errors.meterWater?.message}
            {...form.register("meterWater")}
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
          saveLabel="Simpan serah terima"
        />
      </form>
    </FormDialog>
  );
}

export function BastPdfButton({ document }: { document: BastDocument }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-busy={busy}
      aria-label={`Unduh PDF ${document.bastNumber}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/bast-pdf")
          .then(({ downloadBastPdf }) => downloadBastPdf(document))
          .catch(() => {
            toast.error("PDF BAST gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh BAST"}
    </Button>
  );
}

export function BastSignedDialog({ dealId, bastNumber }: { dealId: string; bastNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(recordBastSignedAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`${bastNumber} bertanda tangan tersimpan.`);
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const title = `Unggah ${bastNumber} bertanda tangan`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="PDF yang sudah ditandatangani kedua pihak."
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={Upload04Icon} size={16} />
          Unggah BAST
        </Button>
      }
    >
      <form
        noValidate
        aria-label="BAST bertanda tangan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!file) {
            setProblem("Unggah PDF BAST bertanda tangan dulu.");
            return;
          }
          setProblem(undefined);
          setUploading(true);
          void uploadPdf(dealId, "bast", file)
            .then((path) => {
              execute({ dealId, path });
            })
            .catch((error: unknown) => {
              setProblem(error instanceof Error ? error.message : "PDF gagal diunggah.");
            })
            .finally(() => {
              setUploading(false);
            });
        }}
      >
        <PdfPicker label="Pilih PDF BAST" file={file} onChange={setFile} />
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan BAST"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}
