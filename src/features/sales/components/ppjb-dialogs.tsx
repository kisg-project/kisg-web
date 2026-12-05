"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Download04Icon,
  File01Icon,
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
import { recordPpjbSignedAction, requestPpjbAction, savePpjbSettingsAction } from "../actions";
import type { PpjbDocument, PpjbSettings } from "../queries";
import { PROOF_MAX_BYTES, ppjbSettingsSchema, type PpjbSettingsInput } from "../schemas";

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

export function PpjbRequestButton({
  dealId,
  code,
  resubmit,
}: {
  dealId: string;
  code: string;
  resubmit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(requestPpjbAction, {
    onSuccess() {
      setOpen(false);
      toast.success("PPJB diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const title = `${resubmit ? "Ajukan ulang" : "Buat"} PPJB ${code}`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      icon={File01Icon}
      tone="primary"
      title={`${title}?`}
      description="Data pembeli dari SPR dan jadwal bayar dipakai di PPJB, lalu diajukan untuk disetujui."
      confirmLabel="Ajukan PPJB"
      busyLabel="Mengajukan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ dealId });
      }}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={File01Icon} size={16} />
          {resubmit ? "Ajukan ulang PPJB" : "Buat PPJB"}
        </Button>
      }
    />
  );
}

export function PpjbPdfButton({
  document,
  verifyBase,
}: {
  document: PpjbDocument;
  verifyBase: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-busy={busy}
      aria-label={`Unduh PDF ${document.ppjbNumber}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/ppjb-pdf")
          .then(({ downloadPpjbPdf }) => downloadPpjbPdf(document, verifyBase))
          .catch(() => {
            toast.error("PDF PPJB gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh PPJB"}
    </Button>
  );
}

export function PpjbSignedDialog({ dealId, ppjbNumber }: { dealId: string; ppjbNumber: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [serial, setSerial] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(recordPpjbSignedAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`${ppjbNumber} tersimpan dengan e-Meterai.`);
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    if (serial.trim().length < 5) {
      setProblem("Isi nomor seri e-Meterai.");
      return;
    }
    if (!file) {
      setProblem("Unggah PDF PPJB bertanda tangan dulu.");
      return;
    }
    if (file.type !== "application/pdf") {
      setProblem("PPJB bertanda tangan harus PDF.");
      return;
    }
    if (file.size > PROOF_MAX_BYTES) {
      setProblem("Ukuran PDF maksimal 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.set("booking", dealId);
      body.set("jenis", "ppjb");
      body.set("file", file);
      const response = await fetch(uploadUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path) {
        setProblem(json?.message ?? "PDF gagal diunggah. Coba lagi.");
        return;
      }
      execute({ dealId, path: json.path, meteraiSerial: serial });
    } catch {
      setProblem("PDF gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  const title = `Unggah ${ppjbNumber} bertanda tangan`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSerial("");
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="PDF yang sudah ditandatangani kedua pihak dan dibubuhi e-Meterai."
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={Upload04Icon} size={16} />
          Unggah PPJB bermeterai
        </Button>
      }
    >
      <form
        noValidate
        aria-label="PPJB bertanda tangan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Nomor seri e-Meterai"
          value={serial}
          maxLength={60}
          onChange={(event) => {
            setSerial(event.target.value);
          }}
        />
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="File PPJB bertanda tangan"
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
            {file ? "Ganti PDF" : "Pilih PDF"}
          </Button>
          {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan PPJB"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}

export function PpjbSettingsDialog({ settings }: { settings: PpjbSettings }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): PpjbSettingsInput => ({
    terms: settings.terms,
    signerName: settings.signerName,
    signerTitle: settings.signerTitle,
  });
  const form = useForm<PpjbSettingsInput>({
    resolver: zodResolver(ppjbSettingsSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(savePpjbSettingsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Isi PPJB tersimpan.");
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
      title="Isi PPJB"
      description="Pasal dan penandatangan perusahaan. Gunakan teks resmi dari notaris atau legal KIS Group."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={settings.terms ? "outline" : "default"}>
          <Icon icon={Settings02Icon} size={18} />
          Isi PPJB
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Isi PPJB"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama penandatangan perusahaan"
            error={errors.signerName?.message}
            {...form.register("signerName")}
          />
          <TextField
            label="Jabatan penandatangan"
            error={errors.signerTitle?.message}
            {...form.register("signerTitle")}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pasal-ppjb">Pasal-pasal PPJB</Label>
          <Textarea
            id="pasal-ppjb"
            rows={12}
            maxLength={12000}
            aria-invalid={errors.terms ? true : undefined}
            {...form.register("terms")}
          />
          {errors.terms?.message ? (
            <p className="text-sm text-destructive">{errors.terms.message}</p>
          ) : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan isi PPJB"
        />
      </form>
    </FormDialog>
  );
}
