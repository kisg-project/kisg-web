"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Delete02Icon,
  File02Icon,
  FolderUploadIcon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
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
import {
  CUSTOMER_DOCUMENT_KINDS,
  CUSTOMER_DOCUMENT_LABEL,
  CUSTOMER_DOCUMENT_STATUS_META,
  type CustomerDocumentKind,
} from "@/config/sales";
import { formatDateWIB } from "@/lib/format";
import { compressImage } from "@/lib/image";
import { cn } from "@/lib/utils";
import {
  addCustomerDocumentAction,
  removeCustomerDocumentAction,
  reviewCustomerDocumentAction,
} from "../actions";
import type { CustomerDocument } from "../queries";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TYPES } from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal") ? "/portal/crm/berkas" : "/crm/berkas";
}

function labelOf(document: Pick<CustomerDocument, "kind" | "note">): string {
  return document.kind === "lainnya" && document.note
    ? document.note
    : CUSTOMER_DOCUMENT_LABEL[document.kind];
}

function UploadDialog({ leadId, missing }: { leadId: string; missing: CustomerDocumentKind[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CustomerDocumentKind | "">("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(addCustomerDocumentAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Berkas tersimpan.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    if (!kind) {
      setProblem("Pilih jenis berkas.");
      return;
    }
    if (kind === "lainnya" && !note.trim()) {
      setProblem("Tulis nama berkas untuk jenis lainnya.");
      return;
    }
    if (!file) {
      setProblem("Pilih foto atau PDF berkas.");
      return;
    }
    setUploading(true);
    try {
      const ready =
        file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
      if (ready.size > DOCUMENT_MAX_BYTES) {
        setProblem("Ukuran berkas maksimal 5 MB.");
        return;
      }
      const body = new FormData();
      body.set("lead", leadId);
      body.set("file", ready);
      const response = await fetch(uploadUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        mimeType?: string;
        size?: number;
        message?: string;
      } | null;
      const mimeType = DOCUMENT_TYPES.find((type) => type === json?.mimeType);
      if (!response.ok || !json?.ok || !json.path || !mimeType || !json.size) {
        setProblem(json?.message ?? "Berkas gagal diunggah. Coba lagi.");
        return;
      }
      execute({ leadId, kind, path: json.path, mimeType, size: json.size, note });
    } catch {
      setProblem("Berkas gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setKind(missing[0] ?? "");
          setNote("");
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Unggah berkas konsumen"
      description="Foto dikompres otomatis. PDF maksimal 5 MB."
      icon={FolderUploadIcon}
      busy={busy}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={Upload04Icon} size={16} />
          Unggah berkas
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Berkas konsumen"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`berkas-jenis-${leadId}`}>Jenis berkas</Label>
          <Select
            value={kind || undefined}
            onValueChange={(value) => {
              const next = CUSTOMER_DOCUMENT_KINDS.find((item) => item === value);
              if (next) setKind(next);
            }}
          >
            <SelectTrigger id={`berkas-jenis-${leadId}`} className="h-11 w-full rounded-md px-3">
              <SelectValue placeholder="Pilih jenis" />
            </SelectTrigger>
            <SelectContent position="popper">
              {CUSTOMER_DOCUMENT_KINDS.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {CUSTOMER_DOCUMENT_LABEL[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <TextField
          label={kind === "lainnya" ? "Nama berkas" : "Keterangan (opsional)"}
          maxLength={200}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            tabIndex={-1}
            aria-label="File berkas konsumen"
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
            <Icon icon={File02Icon} size={16} />
            {file ? "Ganti berkas" : "Pilih foto atau PDF"}
          </Button>
          {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan berkas"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}

function ReviewButtons({ document }: { document: CustomerDocument }) {
  const router = useRouter();
  const label = labelOf(document);
  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const accept = useAction(reviewCustomerDocumentAction, {
    onSuccess() {
      setAccepting(false);
      toast.success(`${label} valid.`);
      router.refresh();
    },
  });
  const reject = useAction(reviewCustomerDocumentAction, {
    onSuccess() {
      setRejecting(false);
      toast.success(`${label} ditolak.`);
      router.refresh();
    },
  });
  const rejectError =
    reject.result.validationErrors?.note?._errors?.[0] ?? reject.result.serverError;
  return (
    <>
      <FormDialog
        open={rejecting}
        onOpenChange={(next) => {
          if (next) {
            setNote("");
            reject.reset();
          }
          setRejecting(next);
        }}
        title={`Tolak ${label}?`}
        description="Marketing diminta mengunggah ulang."
        icon={Cancel01Icon}
        tone="danger"
        busy={reject.isExecuting}
        trigger={
          <Button type="button" size="sm" variant="danger-outline" aria-label={`Tolak ${label}`}>
            Tolak
          </Button>
        }
      >
        <form
          noValidate
          aria-label="Tolak berkas"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            reject.execute({ documentId: document.id, valid: false, note });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`tolak-berkas-${document.id}`}>Alasan</Label>
            <Textarea
              id={`tolak-berkas-${document.id}`}
              rows={2}
              maxLength={300}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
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
            saveLabel="Tolak berkas"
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
        title={`Tandai ${label} valid?`}
        description="Pastikan berkas terbaca jelas dan sesuai data konsumen."
        confirmLabel="Ya, valid"
        busyLabel="Menyimpan"
        busy={accept.isExecuting}
        error={accept.result.serverError}
        onConfirm={() => {
          accept.execute({ documentId: document.id, valid: true });
        }}
        trigger={
          <Button type="button" size="sm" aria-label={`Tandai ${label} valid`}>
            <Icon icon={CheckmarkBadge01Icon} size={16} />
            Valid
          </Button>
        }
      />
    </>
  );
}

function RemoveButton({ document }: { document: CustomerDocument }) {
  const router = useRouter();
  const label = labelOf(document);
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeCustomerDocumentAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`${label} dihapus.`);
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
      icon={Delete02Icon}
      tone="danger"
      title={`Hapus ${label}?`}
      description="Berkas tidak tampil lagi di data konsumen."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ documentId: document.id });
      }}
      trigger={
        <Button type="button" size="icon" variant="ghost" aria-label={`Hapus ${label}`}>
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      }
    />
  );
}

export function CustomerDocuments({
  leadId,
  documents,
  required,
  userId,
  canUpload,
  canReview,
  canManage,
}: {
  leadId: string;
  documents: CustomerDocument[];
  required: readonly CustomerDocumentKind[];
  userId: string;
  canUpload: boolean;
  canReview: boolean;
  canManage: boolean;
}) {
  const valid = new Set(documents.filter((doc) => doc.status === "valid").map((doc) => doc.kind));
  const present = new Set(
    documents.filter((doc) => doc.status !== "ditolak").map((doc) => doc.kind),
  );
  const missing = required.filter((kind) => !present.has(kind));
  const done = required.filter((kind) => valid.has(kind)).length;
  return (
    <section
      aria-labelledby={`berkas-${leadId}`}
      className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`berkas-${leadId}`} className="text-sm font-semibold">
            Berkas konsumen
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {done} dari {required.length} berkas wajib valid
          </p>
        </div>
        {canUpload ? <UploadDialog leadId={leadId} missing={missing} /> : null}
      </div>
      {missing.length > 0 ? (
        <ul aria-label="Berkas wajib yang belum ada" className="flex flex-wrap gap-1.5">
          {missing.map((kind) => (
            <li
              key={kind}
              className="rounded-full border border-dashed border-warning-300 bg-warning-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning-800 dark:bg-warning-950 dark:text-warning-200"
            >
              {CUSTOMER_DOCUMENT_LABEL[kind]}
            </li>
          ))}
        </ul>
      ) : null}
      {documents.length === 0 ? (
        <EmptyState
          icon={File02Icon}
          title="Belum ada berkas"
          description="Unggah KTP, KK, dan NPWP konsumen."
        />
      ) : (
        <ul aria-label="Daftar berkas konsumen" className="grid gap-2">
          {documents.map((document) => {
            const meta = CUSTOMER_DOCUMENT_STATUS_META[document.status];
            const label = labelOf(document);
            const removable =
              canManage || (document.createdBy === userId && document.status !== "valid");
            return (
              <li
                key={document.id}
                aria-label={`Berkas ${label}`}
                className="grid gap-2 rounded-xl border border-(--line-strong) p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon icon={File02Icon} size={16} className="shrink-0 text-muted-foreground" />
                    <span className="truncate font-semibold">{label}</span>
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      meta.tone,
                    )}
                  >
                    {meta.label}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  Diunggah {formatDateWIB(document.createdAt)}.{" "}
                  <a
                    href={`/portal/crm/berkas?dokumen=${document.id}`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                  >
                    Lihat berkas
                  </a>
                  {document.reviewNote ? ` Ditolak: ${document.reviewNote}` : ""}
                </p>
                {(canReview && document.status === "menunggu_cek") || removable ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canReview && document.status === "menunggu_cek" ? (
                      <ReviewButtons document={document} />
                    ) : null}
                    {removable ? <RemoveButton document={document} /> : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
