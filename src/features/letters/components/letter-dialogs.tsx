"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  Delete02Icon,
  Download04Icon,
  FileEditIcon,
  Mail01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  LETTER_PLACEHOLDERS,
  LETTER_SUBJECTS,
  LETTER_SUBJECT_LABEL,
  type LetterSubject,
} from "@/config/letters";
import {
  cancelLetterAction,
  draftLetterAction,
  rejectLetterAction,
  removeLetterTypeAction,
  requestLetterAction,
  saveLetterTypeAction,
  submitLetterAction,
} from "../actions";
import {
  letterRejectSchema,
  letterRequestSchema,
  letterSubmitSchema,
  letterTypeSchema,
} from "../schemas";
import type { Letter, LetterBoard, LetterType } from "../types";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

const isSubject = (value: string): value is LetterSubject =>
  (LETTER_SUBJECTS as readonly string[]).includes(value);

export function LetterRequestDialog({
  board,
  forOthers,
}: {
  board: LetterBoard;
  forOthers: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [taskStartsOn, setTaskStartsOn] = useState("");
  const [taskEndsOn, setTaskEndsOn] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(forOthers ? "Surat dibuat." : "Permintaan surat terkirim.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(requestLetterAction, {
    onSuccess: done,
  });
  const person = board.candidates.find((item) => item.userId === userId);
  const types = board.types.filter((item) =>
    forOthers
      ? !person || item.subject === "semua" || (item.subject === "aktif") === person.isActive
      : item.selfService && item.subject !== "keluar",
  );
  const type = types.find((item) => item.id === typeId);
  const prefix = forOthers ? "surat-hr" : "surat-saya";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setTypeId("");
          setPurpose("");
          setDestination("");
          setTaskStartsOn("");
          setTaskEndsOn("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={forOthers ? "Buat surat" : "Minta surat"}
      description={
        forOthers
          ? "HR memeriksa isi surat sebelum diajukan ke Direktur Utama."
          : "HR memeriksa permintaan, lalu Direktur Utama menyetujui."
      }
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={forOthers ? "default" : "outline"}>
          <Icon icon={PlusSignIcon} size={16} />
          {forOthers ? "Buat surat" : "Minta surat"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={forOthers ? "Buat surat" : "Minta surat"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const issues: Record<string, string> = {};
          if (forOthers && !userId) issues.userId = "Pilih karyawan.";
          const check = letterRequestSchema.safeParse({
            typeId,
            userId: forOthers ? userId || null : null,
            purpose,
            needsAssignment: type?.needsAssignment ?? false,
            destination,
            taskStartsOn,
            taskEndsOn,
          });
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors({ ...(check.success ? {} : issuesByField(check.error.issues)), ...issues });
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        {forOthers ? (
          <Choice
            id={`${prefix}-karyawan`}
            label="Karyawan"
            value={userId}
            options={board.candidates.map((item) => ({
              value: item.userId,
              label: `${item.fullName}, ${item.nip}${item.isActive ? "" : " (sudah keluar)"}`,
            }))}
            error={errors.userId}
            onChange={(value) => {
              setUserId(value);
              setTypeId("");
            }}
          />
        ) : null}
        <Choice
          id={`${prefix}-jenis`}
          label="Jenis surat"
          value={typeId}
          options={types.map((item) => ({ value: item.id, label: item.name }))}
          error={errors.typeId}
          onChange={setTypeId}
        />
        <NoteField
          id={`${prefix}-keperluan`}
          label="Keperluan"
          value={purpose}
          error={errors.purpose}
          onChange={setPurpose}
        />
        {type?.needsAssignment ? (
          <>
            <TextField
              label="Tempat tugas"
              value={destination}
              maxLength={160}
              error={errors.destination}
              onChange={(event) => {
                setDestination(event.target.value);
              }}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Mulai tugas"
                type="date"
                value={taskStartsOn}
                error={errors.taskStartsOn}
                onChange={(event) => {
                  setTaskStartsOn(event.target.value);
                }}
              />
              <TextField
                label="Selesai tugas"
                type="date"
                value={taskEndsOn}
                error={errors.taskEndsOn}
                onChange={(event) => {
                  setTaskEndsOn(event.target.value);
                }}
              />
            </div>
          </>
        ) : null}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          saveLabel={forOthers ? "Buat surat" : "Kirim permintaan"}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function ReviewLetterDialog({ letter }: { letter: Letter }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const done = useDone("Surat diajukan untuk disetujui.", () => {
    setOpen(false);
  });
  const submit = useAction(submitLetterAction, { onSuccess: done });
  const draft = useAction(draftLetterAction, {
    onSuccess: ({ data }) => {
      setBody(data.body);
    },
  });
  const id = `isi-surat-${letter.id}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setBody("");
          setError(undefined);
          submit.reset();
          draft.execute({ id: letter.id });
        }
        setOpen(next);
      }}
      title={`Periksa ${letter.number}`}
      description="Ubah isi surat bila perlu, lalu ajukan ke Direktur Utama."
      icon={FileEditIcon}
      busy={submit.isExecuting}
      trigger={
        <Button type="button">
          <Icon icon={FileEditIcon} size={16} />
          Periksa
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Periksa surat ${letter.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = letterSubmitSchema.safeParse({ id: letter.id, body });
          if (!check.success) {
            setError(check.error.issues[0]?.message);
            return;
          }
          setError(undefined);
          submit.execute(check.data);
        }}
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={id}>Isi surat</Label>
          <Textarea
            id={id}
            rows={14}
            value={body}
            disabled={draft.isExecuting}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              setBody(event.target.value);
            }}
          />
          {error ? (
            <p id={`${id}-error`} className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <ServerError message={draft.result.serverError ?? submit.result.serverError} />
        <FormDialogFooter
          busy={submit.isExecuting}
          disabled={draft.isExecuting}
          saveLabel="Ajukan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function RejectLetterDialog({ letter }: { letter: Letter }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Permintaan surat ditolak.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(rejectLetterAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Tolak ${letter.number}`}
      description="Alasan penolakan dikirim ke peminta surat."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          Tolak
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Tolak surat ${letter.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = letterRejectSchema.safeParse({ id: letter.id, note });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <NoteField
          id={`tolak-surat-${letter.id}`}
          label="Alasan penolakan"
          value={note}
          error={errors.note}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone="danger"
          saveLabel="Tolak permintaan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function CancelLetterDialog({ letter }: { letter: Letter }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Permintaan surat dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelLetterAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Cancel01Icon}
      tone="danger"
      title={`Batalkan ${letter.number}?`}
      description="Permintaan tidak lagi diproses HR."
      confirmLabel="Ya, batalkan"
      busyLabel="Membatalkan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: letter.id });
      }}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan
        </Button>
      }
    />
  );
}

export function LetterPdfButton({ letter, verifyBase }: { letter: Letter; verifyBase: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void import("../letter-pdf")
          .then(({ downloadLetterPdf }) => downloadLetterPdf(letter, verifyBase))
          .catch(() => {
            toast.error("PDF surat gagal dibuat. Coba lagi.");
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

export function LetterTypeDialog({ type }: { type?: LetterType }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState("");
  const [needsAssignment, setNeedsAssignment] = useState(false);
  const [selfService, setSelfService] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(type ? "Template surat disimpan." : "Jenis surat ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveLetterTypeAction, {
    onSuccess: done,
  });
  const prefix = `jenis-surat-${type?.id ?? "baru"}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(type?.name ?? "");
          setBody(type?.body ?? "");
          setSubject(type?.subject ?? "");
          setNeedsAssignment(type?.needsAssignment ?? false);
          setSelfService(type?.selfService ?? false);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={type ? `Ubah ${type.name}` : "Jenis surat"}
      description="Isian dalam kurung kurawal terisi otomatis dari data karyawan."
      icon={type ? PencilEdit01Icon : Mail01Icon}
      busy={isExecuting}
      trigger={
        type ? (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah jenis surat
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={type ? `Ubah template ${type.name}` : "Tambah jenis surat"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = letterTypeSchema.safeParse({
            id: type?.id ?? null,
            name,
            body,
            subject,
            needsAssignment,
            selfService,
          });
          if (!check.success || !isSubject(subject)) {
            setErrors(
              check.success
                ? { subject: "Pilih untuk siapa surat ini." }
                : issuesByField(check.error.issues),
            );
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TextField
          label="Nama surat"
          value={name}
          maxLength={80}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Choice
          id={`${prefix}-untuk`}
          label="Untuk"
          value={subject}
          options={LETTER_SUBJECTS.map((value) => ({ value, label: LETTER_SUBJECT_LABEL[value] }))}
          error={errors.subject}
          onChange={setSubject}
        />
        <label
          htmlFor={`${prefix}-tugas`}
          className="flex min-h-11 items-center gap-3 text-[0.8125rem]"
        >
          <Checkbox
            id={`${prefix}-tugas`}
            checked={needsAssignment}
            onCheckedChange={(value) => {
              setNeedsAssignment(value === true);
            }}
          />
          Butuh tempat dan tanggal tugas
        </label>
        <label
          htmlFor={`${prefix}-mandiri`}
          className="flex min-h-11 items-center gap-3 text-[0.8125rem]"
        >
          <Checkbox
            id={`${prefix}-mandiri`}
            checked={selfService}
            onCheckedChange={(value) => {
              setSelfService(value === true);
            }}
          />
          Karyawan bisa meminta sendiri
        </label>
        {errors.selfService ? (
          <p className="text-xs text-destructive">{errors.selfService}</p>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${prefix}-isi`}>Template</Label>
          <Textarea
            id={`${prefix}-isi`}
            rows={12}
            value={body}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={`${prefix}-isian${errors.body ? ` ${prefix}-isi-error` : ""}`}
            onChange={(event) => {
              setBody(event.target.value);
            }}
          />
          {errors.body ? (
            <p id={`${prefix}-isi-error`} className="text-xs text-destructive">
              {errors.body}
            </p>
          ) : null}
          <p id={`${prefix}-isian`} className="text-xs text-muted-foreground">
            Isian:{" "}
            {LETTER_PLACEHOLDERS.map((item) => `{${item.key}} ${item.label.toLowerCase()}`).join(
              ", ",
            )}
          </p>
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function RemoveLetterTypeDialog({ type }: { type: LetterType }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Jenis surat dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removeLetterTypeAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      tone="danger"
      title={`Hapus ${type.name}?`}
      description="Surat yang sudah dibuat tetap tersimpan."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: type.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}
