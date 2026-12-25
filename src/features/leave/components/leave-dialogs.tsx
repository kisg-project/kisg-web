"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  CalendarRemove01Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import {
  LEAVE_ATTACHMENT_MAX_BYTES,
  LEAVE_ATTACHMENT_TYPES,
  LEAVE_HALF_LABEL,
  LEAVE_HALVES,
  type LeaveHalf,
} from "@/config/leave";
import { compressImage } from "@/lib/image";
import { cancelLeaveAction, previewLeaveDaysAction, requestLeaveAction } from "../actions";
import { leaveRequestSchema } from "../schemas";
import type { LeaveBoard, LeaveRequest } from "../types";
import { ATTACHMENT_PATH, daysLabel, needsAttachment } from "../utils";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal")
    ? ATTACHMENT_PATH
    : ATTACHMENT_PATH.replace(/^\/portal/, "");
}

function isAttachmentType(value: string): value is (typeof LEAVE_ATTACHMENT_TYPES)[number] {
  return (LEAVE_ATTACHMENT_TYPES as readonly string[]).includes(value);
}

async function uploadAttachment(userId: string, file: File) {
  const ready =
    file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
  if (ready.size > LEAVE_ATTACHMENT_MAX_BYTES) throw new Error("Ukuran lampiran maksimal 2 MB.");
  const body = new FormData();
  body.set("karyawan", userId);
  body.set("file", ready);
  const response = await fetch(uploadUrl(), { method: "POST", body });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    path?: string;
    mimeType?: string;
    message?: string;
  } | null;
  if (!response.ok || !json?.ok || !json.path || !json.mimeType) {
    throw new Error(json?.message ?? "Lampiran gagal diunggah. Coba lagi.");
  }
  if (!isAttachmentType(json.mimeType)) throw new Error("Lampiran harus foto atau PDF.");
  return { path: json.path, type: json.mimeType };
}

const FULL_DAY = "penuh";

function halfOf(value: string): LeaveHalf | null {
  return LEAVE_HALVES.find((item) => item === value) ?? null;
}

export function LeaveRequestDialog({
  board,
  forOthers,
  item,
}: {
  board: LeaveBoard;
  forOthers: boolean;
  item?: LeaveRequest;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [half, setHalf] = useState(FULL_DAY);
  const [reason, setReason] = useState("");
  const [handover, setHandover] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [keepFile, setKeepFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(
    item
      ? "Pengajuan cuti diubah."
      : forOthers
        ? "Cuti diajukan untuk karyawan."
        : "Pengajuan cuti terkirim.",
    () => {
      setOpen(false);
    },
  );
  const { execute, isExecuting, result, reset } = useAction(requestLeaveAction, {
    onSuccess: done,
  });
  const preview = useAction(previewLeaveDaysAction);
  const subjectId = item?.userId ?? (forOthers ? userId : board.viewerId);
  const person = board.employees.find((entry) => entry.userId === subjectId);
  const gender =
    forOthers || (item && item.userId !== board.viewerId)
      ? (person?.gender ?? null)
      : board.viewerGender;
  const types = board.types.filter((entry) => !entry.gender || !gender || entry.gender === gender);
  const type = types.find((entry) => entry.id === typeId);
  const halfAllowed = Boolean(type?.allowHalfDay && startsOn && startsOn === endsOn);
  const days = preview.result.data?.days;
  const ownBalance =
    subjectId === board.viewerId && board.balance
      ? board.balance.available - board.balance.pending
      : person
        ? person.available - person.pending
        : null;
  const balance =
    ownBalance === null
      ? null
      : ownBalance + (item?.status === "menunggu" && item.usesBalance ? item.days : 0);
  const attachmentNeeded = type ? needsAttachment(type, days ?? 1) : false;
  const prefix = item ? `cuti-${item.id}` : forOthers ? "cuti-hr" : "cuti-saya";
  const busy = isExecuting || uploading;

  const refresh = (next: {
    typeId: string;
    startsOn: string;
    endsOn: string;
    half: string;
    userId: string;
  }) => {
    const chosen = board.types.find((entry) => entry.id === next.typeId);
    if (!chosen || !next.startsOn || !next.endsOn || next.endsOn < next.startsOn) {
      preview.reset();
      return;
    }
    preview.execute({
      typeId: next.typeId,
      userId: next.userId || null,
      startsOn: next.startsOn,
      endsOn: next.endsOn,
      half: chosen.allowHalfDay && next.startsOn === next.endsOn ? halfOf(next.half) : null,
    });
  };
  const current = { typeId, startsOn, endsOn, half, userId: subjectId };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const first = {
            typeId: item?.typeId ?? "",
            startsOn: item?.startsOn ?? board.today,
            endsOn: item?.endsOn ?? board.today,
            half: item?.half ?? FULL_DAY,
            userId: item?.userId ?? (forOthers ? "" : board.viewerId),
          };
          setUserId(item?.userId ?? "");
          setTypeId(first.typeId);
          setStartsOn(first.startsOn);
          setEndsOn(first.endsOn);
          setHalf(first.half);
          setReason(item?.reason ?? "");
          setHandover(item?.handover ?? "");
          setFile(null);
          setKeepFile(Boolean(item?.attachmentPath));
          setProblem(undefined);
          setErrors({});
          reset();
          refresh(first);
        }
        setOpen(next);
      }}
      title={
        item ? `Ubah ${item.number}` : forOthers ? "Ajukan untuk karyawan" : "Ajukan cuti atau izin"
      }
      description="Pengajuan diteruskan ke penyetuju sesuai alur persetujuan."
      icon={item ? PencilEdit01Icon : CalendarRemove01Icon}
      busy={busy}
      trigger={
        item ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm" variant={forOthers ? "outline" : "default"}>
            <Icon icon={PlusSignIcon} size={16} />
            {forOthers ? "Ajukan untuk karyawan" : "Ajukan cuti"}
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={
          item
            ? `Ubah pengajuan ${item.number}`
            : forOthers
              ? "Ajukan cuti untuk karyawan"
              : "Ajukan cuti"
        }
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const issues: Record<string, string> = {};
          if (forOthers && !item && !userId) issues.userId = "Pilih karyawan.";
          if (attachmentNeeded && !file && !keepFile)
            issues.attachment = "Lampirkan surat pendukung.";
          const draft = {
            id: item?.id ?? null,
            userId: forOthers ? userId || null : null,
            typeId,
            startsOn,
            endsOn,
            half: halfAllowed ? halfOf(half) : null,
            reason,
            handover,
            attachmentPath: keepFile ? (item?.attachmentPath ?? null) : null,
            attachmentType:
              keepFile && item?.attachmentType && isAttachmentType(item.attachmentType)
                ? item.attachmentType
                : null,
          };
          const check = leaveRequestSchema.safeParse(draft);
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors({ ...(check.success ? {} : issuesByField(check.error.issues)), ...issues });
            return;
          }
          setErrors({});
          setProblem(undefined);
          if (!file) {
            execute(check.data);
            return;
          }
          setUploading(true);
          void uploadAttachment(subjectId, file)
            .then((uploaded) => {
              execute({
                ...check.data,
                attachmentPath: uploaded.path,
                attachmentType: uploaded.type,
              });
            })
            .catch((error: unknown) => {
              setProblem(
                error instanceof Error ? error.message : "Lampiran gagal diunggah. Coba lagi.",
              );
            })
            .finally(() => {
              setUploading(false);
            });
        }}
      >
        {forOthers && !item ? (
          <Choice
            id={`${prefix}-karyawan`}
            label="Karyawan"
            value={userId}
            options={board.employees.map((entry) => ({
              value: entry.userId,
              label: `${entry.fullName}, ${entry.nip}`,
            }))}
            error={errors.userId}
            onChange={(value) => {
              setUserId(value);
              setTypeId("");
              refresh({ ...current, userId: value, typeId: "" });
            }}
          />
        ) : null}
        <Choice
          id={`${prefix}-jenis`}
          label="Jenis"
          value={typeId}
          options={types.map((entry) => ({ value: entry.id, label: entry.name }))}
          error={errors.typeId}
          onChange={(value) => {
            setTypeId(value);
            refresh({ ...current, typeId: value });
          }}
        />
        {type?.description ? (
          <p className="-mt-2 text-xs text-muted-foreground">{type.description}</p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Mulai"
            type="date"
            value={startsOn}
            error={errors.startsOn}
            onChange={(event) => {
              const value = event.target.value;
              const nextEnd = endsOn && endsOn >= value ? endsOn : value;
              setStartsOn(value);
              setEndsOn(nextEnd);
              refresh({ ...current, startsOn: value, endsOn: nextEnd });
            }}
          />
          <TextField
            label="Selesai"
            type="date"
            value={endsOn}
            min={startsOn || undefined}
            error={errors.endsOn}
            onChange={(event) => {
              setEndsOn(event.target.value);
              refresh({ ...current, endsOn: event.target.value });
            }}
          />
        </div>
        {halfAllowed ? (
          <Choice
            id={`${prefix}-setengah`}
            label="Lama"
            value={half}
            options={[
              { value: FULL_DAY, label: "Sehari penuh" },
              { value: "pagi", label: LEAVE_HALF_LABEL.pagi },
              { value: "siang", label: LEAVE_HALF_LABEL.siang },
            ]}
            error={errors.half}
            onChange={(value) => {
              setHalf(value);
              refresh({ ...current, half: value });
            }}
          />
        ) : null}
        {type && days !== undefined ? (
          <p role="status" className="rounded-lg bg-(--band-soft) px-3 py-2 text-[0.8125rem]">
            {days > 0
              ? `${daysLabel(days)} ${type.dayBasis === "kalender" ? "kalender" : "kerja"}`
              : "Tanggal yang dipilih bukan hari kerja."}
            {type.usesBalance && balance !== null
              ? `. Sisa saldo ${daysLabel(Math.max(balance, 0))}.`
              : null}
          </p>
        ) : null}
        <NoteField
          id={`${prefix}-alasan`}
          label="Alasan"
          value={reason}
          error={errors.reason}
          onChange={setReason}
        />
        <TextField
          label="Serah terima tugas (opsional)"
          value={handover}
          maxLength={300}
          error={errors.handover}
          onChange={(event) => {
            setHandover(event.target.value);
          }}
        />
        <div className="grid gap-2">
          <p className="text-sm font-medium">
            {attachmentNeeded ? "Lampiran (wajib)" : "Lampiran (opsional)"}
          </p>
          {file || keepFile ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-1.5 text-sm">
              <span className="min-w-0 break-all">{file ? file.name : "Lampiran tersimpan"}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Hapus lampiran"
                onClick={() => {
                  setFile(null);
                  setKeepFile(false);
                }}
              >
                <Icon icon={Delete02Icon} size={16} />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => input.current?.click()}
            >
              <Icon icon={Upload04Icon} size={16} />
              Pilih lampiran
            </Button>
          )}
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="File lampiran"
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (chosen) {
                setFile(chosen);
                setKeepFile(false);
              }
            }}
          />
          {errors.attachment ? (
            <p className="text-xs text-destructive">{errors.attachment}</p>
          ) : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          busyLabel={uploading ? "Mengunggah" : "Mengirim"}
          saveLabel={item ? "Simpan" : "Ajukan"}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function CancelLeaveDialog({ item, needsNote }: { item: LeaveRequest; needsNote: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const done = useDone("Pengajuan cuti dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelLeaveAction, { onSuccess: done });
  const trigger = (
    <Button type="button" variant="danger-outline">
      <Icon icon={Cancel01Icon} size={16} />
      Batalkan
    </Button>
  );
  if (!needsNote) {
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (next) reset();
          setOpen(next);
        }}
        icon={Cancel01Icon}
        tone="danger"
        title={`Batalkan ${item.number}?`}
        description={
          item.status === "disetujui"
            ? "Cuti batal dan saldo yang terpakai kembali."
            : "Pengajuan tidak lagi diproses penyetuju."
        }
        confirmLabel="Ya, batalkan"
        busyLabel="Membatalkan"
        busy={isExecuting}
        error={result.serverError}
        onConfirm={() => {
          execute({ id: item.id, note: "" });
        }}
        trigger={trigger}
      />
    );
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={`Batalkan ${item.number}`}
      description="Cuti batal, saldo yang terpakai kembali, dan karyawan mendapat pemberitahuan."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={trigger}
    >
      <form
        noValidate
        aria-label={`Batalkan cuti ${item.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setError("Tulis alasan pembatalan minimal 5 karakter.");
            return;
          }
          setError(undefined);
          execute({ id: item.id, note: note.trim() });
        }}
      >
        <NoteField
          id={`batal-cuti-${item.id}`}
          label="Alasan pembatalan"
          value={note}
          error={error}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone="danger"
          saveLabel="Batalkan cuti"
          busyLabel="Membatalkan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
