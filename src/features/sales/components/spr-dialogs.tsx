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
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { recordSprSignedAction, requestSprAction, saveSprTermsAction } from "../actions";
import type { DealBuyer, SprDocument } from "../queries";
import {
  PROOF_MAX_BYTES,
  sprRequestSchema,
  sprTermsSchema,
  type SprRequestInput,
  type SprRequestValues,
  type SprTermsInput,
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

export function SprRequestDialog({
  dealId,
  code,
  leadName,
  buyer,
  resubmit,
}: {
  dealId: string;
  code: string;
  leadName: string;
  buyer?: DealBuyer | null;
  resubmit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): SprRequestInput => ({
    dealId,
    fullName: buyer?.fullName ?? leadName,
    nik: buyer?.nik ?? "",
    address: buyer?.address ?? "",
    birthPlace: buyer?.birthPlace ?? "",
    birthDate: buyer?.birthDate ?? "",
    occupation: buyer?.occupation ?? "",
    email: buyer?.email ?? "",
  });
  const form = useForm<SprRequestInput, unknown, SprRequestValues>({
    resolver: zodResolver(sprRequestSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(requestSprAction, {
    onSuccess() {
      setOpen(false);
      toast.success("SPR diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = `${resubmit ? "Ajukan ulang" : "Buat"} SPR ${code}`;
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
      description="Isi data pembeli sesuai KTP. SPR diajukan ke atasan untuk disetujui."
      icon={File01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={File01Icon} size={16} />
          {resubmit ? "Ajukan ulang SPR" : "Buat SPR"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Data pembeli SPR"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama sesuai KTP"
            error={errors.fullName?.message}
            {...form.register("fullName")}
          />
          <TextField
            label="NIK"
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
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Pekerjaan (opsional)"
            error={errors.occupation?.message}
            {...form.register("occupation")}
          />
          <TextField
            label="Email (opsional)"
            type="email"
            inputMode="email"
            error={errors.email?.message}
            {...form.register("email")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ajukan SPR"
          busyLabel="Mengajukan"
        />
      </form>
    </FormDialog>
  );
}

export function SprPdfButton({
  document,
  verifyBase,
}: {
  document: SprDocument;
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
      aria-label={`Unduh PDF ${document.sprNumber}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/spr-pdf")
          .then(({ downloadSprPdf }) => downloadSprPdf(document, verifyBase))
          .catch(() => {
            toast.error("PDF SPR gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh PDF"}
    </Button>
  );
}

export function SprSignedDialog({ dealId, sprNumber }: { dealId: string; sprNumber: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [serial, setSerial] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(recordSprSignedAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`${sprNumber} tersimpan dengan e-Meterai.`);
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
      setProblem("Unggah PDF SPR bertanda tangan dulu.");
      return;
    }
    if (file.type !== "application/pdf") {
      setProblem("SPR bertanda tangan harus PDF.");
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
      body.set("jenis", "spr");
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
  const title = `Unggah ${sprNumber} bertanda tangan`;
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
      description="PDF yang sudah ditandatangani pembeli dan dibubuhi e-Meterai di portal distributor."
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={Upload04Icon} size={16} />
          Unggah SPR bermeterai
        </Button>
      }
    >
      <form
        noValidate
        aria-label="SPR bertanda tangan"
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
            aria-label="File SPR bertanda tangan"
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
          saveLabel="Simpan SPR"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}

export function SprTermsDialog({ terms }: { terms: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<SprTermsInput>({
    resolver: zodResolver(sprTermsSchema),
    defaultValues: { terms },
  });
  const { execute, isExecuting, result, reset } = useAction(saveSprTermsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Syarat SPR tersimpan.");
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset({ terms });
          reset();
        }
        setOpen(next);
      }}
      title="Syarat SPR"
      description="Dicetak di setiap SPR. Gunakan teks resmi dari legal KIS Group."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={terms ? "outline" : "default"}>
          <Icon icon={Settings02Icon} size={18} />
          Syarat SPR
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Syarat SPR"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="syarat-spr">Syarat dan ketentuan</Label>
          <Textarea id="syarat-spr" rows={10} maxLength={6000} {...form.register("terms")} />
          {form.formState.errors.terms?.message ? (
            <p className="text-sm text-destructive">{form.formState.errors.terms.message}</p>
          ) : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan syarat"
        />
      </form>
    </FormDialog>
  );
}
