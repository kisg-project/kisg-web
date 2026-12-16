"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  File02Icon,
  FolderUploadIcon,
  PencilEdit01Icon,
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
import {
  EMPLOYEE_DOCUMENT_KINDS,
  EMPLOYEE_DOCUMENT_LABEL,
  EMPLOYEE_DOCUMENT_MAX_BYTES,
  EMPLOYEE_DOCUMENT_TYPES,
  type EmployeeDocumentKind,
} from "@/config/hr";
import { formatDateWIB } from "@/lib/format";
import { compressImage } from "@/lib/image";
import { cn } from "@/lib/utils";
import {
  addEmployeeDocumentAction,
  removeEmployeeDocumentAction,
  updateEmployeeDocumentAction,
} from "../actions";
import { employeeDocumentDetailsSchema, employeeDocumentSchema } from "../schemas";
import { documentLabel, expiryState } from "../utils";
import type { EmployeeDocument } from "../queries";

const BERKAS_PATH = "/portal/akun/berkas";

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal") ? BERKAS_PATH : "/akun/berkas";
}

const EXPIRY_TONE = {
  aman: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
  segera: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
  lewat: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
} as const;

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

interface Details {
  note: string;
  documentNumber: string;
  issuedOn: string;
  expiresOn: string;
}

const EMPTY_DETAILS: Details = { note: "", documentNumber: "", issuedOn: "", expiresOn: "" };

function DetailFields({
  isOther,
  value,
  errors,
  onChange,
}: {
  isOther: boolean;
  value: Details;
  errors: Partial<Record<keyof Details, string>>;
  onChange: (next: Details) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label={isOther ? "Nama dokumen" : "Keterangan (opsional)"}
        maxLength={120}
        value={value.note}
        error={errors.note}
        onChange={(event) => {
          onChange({ ...value, note: event.target.value });
        }}
      />
      <TextField
        label="Nomor dokumen (opsional)"
        maxLength={60}
        value={value.documentNumber}
        error={errors.documentNumber}
        onChange={(event) => {
          onChange({ ...value, documentNumber: event.target.value });
        }}
      />
      <TextField
        label="Tanggal terbit (opsional)"
        type="date"
        value={value.issuedOn}
        error={errors.issuedOn}
        onChange={(event) => {
          onChange({ ...value, issuedOn: event.target.value });
        }}
      />
      <TextField
        label="Berlaku sampai (opsional)"
        type="date"
        value={value.expiresOn}
        error={errors.expiresOn}
        onChange={(event) => {
          onChange({ ...value, expiresOn: event.target.value });
        }}
      />
    </div>
  );
}

function fieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const errors: Partial<Record<keyof Details, string>> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (key === "note" || key === "documentNumber" || key === "issuedOn" || key === "expiresOn") {
      errors[key] ??= issue.message;
    }
  }
  return errors;
}

function UploadDocumentDialog({ userId }: { userId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<EmployeeDocumentKind | "">("");
  const [details, setDetails] = useState<Details>(EMPTY_DETAILS);
  const [errors, setErrors] = useState<Partial<Record<keyof Details, string>>>({});
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(addEmployeeDocumentAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Dokumen tersimpan.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    setErrors({});
    if (!kind) {
      setProblem("Pilih jenis dokumen.");
      return;
    }
    const check = employeeDocumentSchema.safeParse({
      userId,
      kind,
      path: `${userId}/cek`,
      mimeType: "application/pdf",
      size: 1,
      ...details,
    });
    if (!check.success) {
      setErrors(fieldErrors(check.error.issues));
      return;
    }
    if (!file) {
      setProblem("Pilih foto atau PDF dokumen.");
      return;
    }
    setUploading(true);
    try {
      const ready =
        file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
      if (ready.size > EMPLOYEE_DOCUMENT_MAX_BYTES) {
        setProblem("Ukuran berkas maksimal 5 MB.");
        return;
      }
      const body = new FormData();
      body.set("karyawan", userId);
      body.set("file", ready);
      const response = await fetch(uploadUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        mimeType?: string;
        size?: number;
        message?: string;
      } | null;
      const mimeType = EMPLOYEE_DOCUMENT_TYPES.find((type) => type === json?.mimeType);
      if (!response.ok || !json?.ok || !json.path || !mimeType || !json.size) {
        setProblem(json?.message ?? "Berkas gagal diunggah. Coba lagi.");
        return;
      }
      execute({ userId, kind, path: json.path, mimeType, size: json.size, ...details });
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
          setKind("");
          setDetails(EMPTY_DETAILS);
          setErrors({});
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Unggah dokumen"
      description="Foto dikompres otomatis. PDF maksimal 5 MB."
      icon={FolderUploadIcon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Upload04Icon} size={16} />
          Unggah dokumen
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Dokumen karyawan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="dokumen-jenis">Jenis dokumen</Label>
          <Select
            value={kind || undefined}
            onValueChange={(value) => {
              const next = EMPLOYEE_DOCUMENT_KINDS.find((item) => item === value);
              if (next) setKind(next);
            }}
          >
            <SelectTrigger id="dokumen-jenis" className="h-11 w-full rounded-md px-3">
              <SelectValue placeholder="Pilih jenis" />
            </SelectTrigger>
            <SelectContent position="popper">
              {EMPLOYEE_DOCUMENT_KINDS.map((item) => (
                <SelectItem key={item} value={item} className="min-h-10">
                  {EMPLOYEE_DOCUMENT_LABEL[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DetailFields
          isOther={kind === "lainnya"}
          value={details}
          errors={errors}
          onChange={setDetails}
        />
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            tabIndex={-1}
            aria-label="File dokumen"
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
          saveLabel="Simpan dokumen"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}

function EditDocumentDialog({ document }: { document: EmployeeDocument }) {
  const router = useRouter();
  const label = documentLabel(document);
  const initial = (): Details => ({
    note: document.note ?? "",
    documentNumber: document.documentNumber ?? "",
    issuedOn: document.issuedOn ?? "",
    expiresOn: document.expiresOn ?? "",
  });
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<Details>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Details, string>>>({});
  const { execute, isExecuting, result, reset } = useAction(updateEmployeeDocumentAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Dokumen diperbarui.");
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDetails(initial());
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Ubah ${label}`}
      icon={PencilEdit01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={`Ubah ${label}`}>
          <Icon icon={PencilEdit01Icon} size={16} />
          Ubah
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Ubah ${label}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { id: document.id, isOther: document.kind === "lainnya", ...details };
          const check = employeeDocumentDetailsSchema.safeParse(input);
          if (!check.success) {
            setErrors(fieldErrors(check.error.issues));
            return;
          }
          execute(input);
        }}
      >
        <DetailFields
          isOther={document.kind === "lainnya"}
          value={details}
          errors={errors}
          onChange={setDetails}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan"
        />
      </form>
    </FormDialog>
  );
}

function RemoveDocumentButton({ document }: { document: EmployeeDocument }) {
  const router = useRouter();
  const label = documentLabel(document);
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeEmployeeDocumentAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Dokumen dihapus.");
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
      title={`Hapus ${label}?`}
      description="Dokumen ini hilang dari data karyawan."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: document.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline" aria-label={`Hapus ${label}`}>
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}

export function EmployeeDocuments({
  userId,
  documents,
  today,
}: {
  userId: string;
  documents: readonly EmployeeDocument[];
  today: string;
}) {
  return (
    <section
      aria-labelledby="karyawan-dokumen"
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="karyawan-dokumen" className="text-sm font-semibold">
          Dokumen
        </h2>
        <UploadDocumentDialog userId={userId} />
      </div>
      {documents.length === 0 ? (
        <p className="text-[0.8125rem] text-muted-foreground">Belum ada dokumen.</p>
      ) : (
        <ul aria-label="Daftar dokumen" className="grid gap-2">
          {documents.map((document) => {
            const label = documentLabel(document);
            const state = expiryState(document.expiresOn, today);
            return (
              <li
                key={document.id}
                aria-label={label}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] font-medium">
                    <span className="truncate">{label}</span>
                    {state && document.expiresOn ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                          EXPIRY_TONE[state],
                        )}
                      >
                        {state === "lewat"
                          ? `Habis ${formatDateWIB(document.expiresOn)}`
                          : `Berlaku sampai ${formatDateWIB(document.expiresOn)}`}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      document.kind === "lainnya" ? null : document.note,
                      document.documentNumber ? `No. ${document.documentNumber}` : null,
                      `Diunggah ${formatDateWIB(document.createdAt)}`,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    .{" "}
                    <a
                      href={`${BERKAS_PATH}?dokumen=${document.id}`}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Lihat {label}
                    </a>
                  </p>
                </div>
                <div className="flex gap-2">
                  <EditDocumentDialog document={document} />
                  <RemoveDocumentButton document={document} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
