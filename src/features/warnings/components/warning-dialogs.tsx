"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  Delete02Icon,
  Download04Icon,
  File02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  SentIcon,
  Upload04Icon,
  UserBlock01Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import {
  WARNING_EVIDENCE_MAX_BYTES,
  WARNING_EVIDENCE_TYPES,
  WARNING_LEVELS,
  WARNING_LEVEL_LABEL,
  WARNING_MAX_EVIDENCE,
  warningLevelRank,
  type WarningLevel,
} from "@/config/warnings";
import { formatDateWIB } from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  cancelWarningAction,
  refuseWarningAction,
  revokeWarningAction,
  saveWarningAction,
  submitWarningAction,
} from "../actions";
import { warningSchema } from "../schemas";
import type { WarningBoard, WarningCandidate, WarningLetter } from "../types";
import { evidenceLabel, fileSizeLabel } from "../utils";
import { EVIDENCE_PATH } from "./warning-detail";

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
    ? EVIDENCE_PATH
    : EVIDENCE_PATH.replace(/^\/portal/, "");
}

function isLevel(value: string): value is WarningLevel {
  return (WARNING_LEVELS as readonly string[]).includes(value);
}

function isEvidenceType(value: string): value is (typeof WARNING_EVIDENCE_TYPES)[number] {
  return (WARNING_EVIDENCE_TYPES as readonly string[]).includes(value);
}

function standing(person: WarningCandidate | undefined): string | null {
  if (!person) return null;
  if (!person.activeLevel || !person.activeUntil) {
    return "Belum ada surat peringatan aktif. Tingkat awal SP1.";
  }
  return `${WARNING_LEVEL_LABEL[person.activeLevel]} aktif sampai ${formatDateWIB(person.activeUntil)}. Tingkat paling rendah sekarang ${WARNING_LEVEL_LABEL[person.nextLevel]}.`;
}

interface Pending {
  key: number;
  file: File;
}

async function uploadEvidence(userId: string, file: File) {
  const ready =
    file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
  if (ready.size > WARNING_EVIDENCE_MAX_BYTES) throw new Error("Ukuran bukti maksimal 5 MB.");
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
  if (!response.ok || !json?.ok || !json.path || !json.size || !json.mimeType) {
    throw new Error(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
  }
  if (!isEvidenceType(json.mimeType)) throw new Error("Bukti harus foto atau PDF.");
  return { path: json.path, mime: json.mimeType, size: json.size };
}

export function WarningFormDialog({
  board,
  letter,
  today,
}: {
  board: WarningBoard;
  letter?: WarningLetter;
  today: string;
}) {
  const key = letter?.id ?? "baru";
  const input = useRef<HTMLInputElement>(null);
  const counter = useRef(0);
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [level, setLevel] = useState("");
  const [incidentOn, setIncidentOn] = useState("");
  const [violation, setViolation] = useState("");
  const [chronology, setChronology] = useState("");
  const [keep, setKeep] = useState<string[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const done = useDone(
    letter ? "Surat peringatan diperbarui." : "Draf surat peringatan dibuat.",
    () => {
      setOpen(false);
    },
  );
  const { execute, isExecuting, result, reset } = useAction(saveWarningAction, {
    onSuccess: done,
  });
  const busy = uploading || isExecuting;
  const choices = board.candidates.filter(
    (person) => !person.hasOpen || person.userId === letter?.userId,
  );
  const person = board.candidates.find((item) => item.userId === userId);
  const floor = person?.nextLevel ?? "sp1";
  const levels = WARNING_LEVELS.filter(
    (value) => warningLevelRank(value) >= warningLevelRank(floor),
  );
  const kept = (letter?.evidence ?? []).filter((item) => keep.includes(item.id));
  const total = kept.length + pending.length;

  const submit = async () => {
    setProblem(undefined);
    const draft = {
      id: letter?.id ?? null,
      userId,
      level,
      violation,
      chronology,
      incidentOn,
      evidence: [],
      keep,
    };
    const check = warningSchema.safeParse(draft);
    const issues = check.success ? {} : issuesByField(check.error.issues);
    if (total > WARNING_MAX_EVIDENCE) {
      issues.evidence = `Bukti paling banyak ${String(WARNING_MAX_EVIDENCE)} berkas.`;
    }
    if (!isLevel(level)) issues.level = "Pilih tingkat surat peringatan.";
    setErrors(issues);
    if (Object.keys(issues).length > 0 || !isLevel(level)) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const item of pending) uploaded.push(await uploadEvidence(userId, item.file));
      execute({ ...draft, level, evidence: uploaded });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Bukti gagal diunggah. Coba lagi.");
    } finally {
      setUploading(false);
    }
  };

  const name = letter ? `Ubah surat peringatan ${letter.number}` : "Buat surat peringatan";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setErrors({});
          setProblem(undefined);
          reset();
          setUserId(letter?.userId ?? "");
          setLevel(letter?.level ?? "");
          setIncidentOn(letter?.incidentOn ?? "");
          setViolation(letter?.violation ?? "");
          setChronology(letter?.chronology ?? "");
          setKeep((letter?.evidence ?? []).map((item) => item.id));
          setPending([]);
        }
        setOpen(next);
      }}
      title={letter ? "Ubah surat peringatan" : "Surat peringatan"}
      description="Terbit setelah disetujui Direktur Utama."
      icon={letter ? PencilEdit01Icon : PlusSignIcon}
      busy={busy}
      trigger={
        letter ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Buat SP
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={name}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {letter ? (
          <p className="text-sm font-medium">{letter.fullName}</p>
        ) : (
          <Choice
            id="sp-karyawan"
            label="Karyawan"
            value={userId}
            onChange={(value) => {
              setUserId(value);
              setLevel(board.candidates.find((item) => item.userId === value)?.nextLevel ?? "");
            }}
            error={errors.userId}
            options={choices.map((item) => ({
              value: item.userId,
              label: item.nip ? `${item.name}, ${item.nip}` : item.name,
            }))}
          />
        )}
        {person ? (
          <p
            role="status"
            className="rounded-lg border border-(--line-strong) px-3 py-2 text-xs [overflow-wrap:anywhere]"
          >
            {standing(person)}
            {person.activeLevel === "sp3"
              ? " Pelanggaran ini bisa menjadi dasar pemutusan hubungan kerja."
              : ""}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`sp-tingkat-${key}`}
            label="Tingkat"
            value={level}
            onChange={setLevel}
            error={errors.level}
            options={levels.map((value) => ({ value, label: WARNING_LEVEL_LABEL[value] }))}
          />
          <TextField
            label="Tanggal kejadian"
            type="date"
            max={today}
            value={incidentOn}
            error={errors.incidentOn}
            onChange={(event) => {
              setIncidentOn(event.target.value);
            }}
          />
        </div>
        <TextField
          label="Pelanggaran"
          value={violation}
          maxLength={300}
          error={errors.violation}
          onChange={(event) => {
            setViolation(event.target.value);
          }}
        />
        <NoteField
          id={`sp-kronologi-${key}`}
          label="Kronologi"
          value={chronology}
          onChange={setChronology}
          error={errors.chronology}
        />
        <div role="group" aria-label="Bukti" className="grid gap-2">
          <p className="text-sm font-medium">Bukti (opsional)</p>
          {kept.length + pending.length > 0 ? (
            <ul aria-label="Bukti terlampir" className="grid gap-1.5">
              {kept.map((item, index) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-1.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon icon={File02Icon} size={16} />
                    {evidenceLabel(item.mime, index)}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {fileSizeLabel(item.size)}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${evidenceLabel(item.mime, index)}`}
                    onClick={() => {
                      setKeep((list) => list.filter((id) => id !== item.id));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                  </Button>
                </li>
              ))}
              {pending.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-1.5 text-sm"
                >
                  <span className="min-w-0 break-all">{item.file.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${item.file.name}`}
                    onClick={() => {
                      setPending((list) => list.filter((entry) => entry.key !== item.key));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <input
            ref={input}
            type="file"
            multiple
            accept="application/pdf,image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="File bukti"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              setPending((list) => [
                ...list,
                ...files.map((file) => {
                  counter.current += 1;
                  return { key: counter.current, file };
                }),
              ]);
            }}
          />
          {total < WARNING_MAX_EVIDENCE ? (
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => input.current?.click()}
            >
              <Icon icon={Upload04Icon} size={16} />
              Tambah bukti
            </Button>
          ) : null}
          {errors.evidence ? <p className="text-xs text-destructive">{errors.evidence}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan draf"
        />
      </form>
    </FormDialog>
  );
}

export function SubmitWarningButton({ letter }: { letter: WarningLetter }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Surat peringatan diajukan untuk disetujui.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(submitWarningAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Ajukan ${letter.number}?`}
      description="Isi surat terkunci sampai diputuskan."
      confirmLabel="Ajukan"
      busyLabel="Mengajukan"
      icon={SentIcon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: letter.id });
      }}
      trigger={
        <Button type="button">
          <Icon icon={SentIcon} size={16} />
          Ajukan
        </Button>
      }
    />
  );
}

function NoteDialog({
  letter,
  title,
  description,
  trigger,
  label,
  saveLabel,
  danger,
  icon,
  formLabel,
  minMessage,
  action,
  successMessage,
}: {
  letter: WarningLetter;
  title: string;
  description: string;
  trigger: string;
  label: string;
  saveLabel: string;
  danger: boolean;
  icon: typeof Cancel01Icon;
  formLabel: string;
  minMessage: string;
  action: typeof cancelWarningAction | typeof revokeWarningAction | typeof refuseWarningAction;
  successMessage: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const done = useDone(successMessage, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(action, { onSuccess: done });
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
      title={title}
      description={description}
      icon={icon}
      tone={danger ? "danger" : undefined}
      busy={isExecuting}
      trigger={
        <Button type="button" variant={danger ? "danger-outline" : "outline"}>
          <Icon icon={icon} size={16} />
          {trigger}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={formLabel}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setError(minMessage);
            return;
          }
          setError(undefined);
          execute({ id: letter.id, note });
        }}
      >
        <NoteField
          id={`${formLabel.replaceAll(" ", "-").toLowerCase()}-${letter.id}`}
          label={label}
          value={note}
          onChange={setNote}
          error={error}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel={saveLabel}
          tone={danger ? "danger" : undefined}
        />
      </form>
    </FormDialog>
  );
}

export function CancelWarningDialog({ letter }: { letter: WarningLetter }) {
  return (
    <NoteDialog
      letter={letter}
      title={`Batalkan ${letter.number}?`}
      description="Surat peringatan tidak akan diterbitkan."
      trigger="Batalkan"
      label="Alasan pembatalan"
      saveLabel="Ya, batalkan"
      danger
      icon={Cancel01Icon}
      formLabel={`Batalkan surat peringatan ${letter.number}`}
      minMessage="Tulis alasan pembatalan minimal 5 karakter."
      action={cancelWarningAction}
      successMessage="Surat peringatan dibatalkan."
    />
  );
}

export function RevokeWarningDialog({ letter }: { letter: WarningLetter }) {
  return (
    <NoteDialog
      letter={letter}
      title={`Cabut ${letter.number}?`}
      description="Surat tidak lagi dihitung sebagai peringatan aktif."
      trigger="Cabut"
      label="Alasan pencabutan"
      saveLabel="Ya, cabut"
      danger
      icon={Cancel01Icon}
      formLabel={`Cabut surat peringatan ${letter.number}`}
      minMessage="Tulis alasan pencabutan minimal 5 karakter."
      action={revokeWarningAction}
      successMessage="Surat peringatan dicabut."
    />
  );
}

export function RefuseWarningDialog({ letter }: { letter: WarningLetter }) {
  return (
    <NoteDialog
      letter={letter}
      title="Catat penolakan tanda tangan"
      description="Surat tetap berlaku walau tidak ditandatangani."
      trigger="Menolak tanda tangan"
      label="Kejadian dan saksi"
      saveLabel="Catat"
      danger={false}
      icon={UserBlock01Icon}
      formLabel={`Catat penolakan ${letter.number}`}
      minMessage="Tulis kejadian dan saksinya minimal 5 karakter."
      action={refuseWarningAction}
      successMessage="Penolakan tanda tangan dicatat."
    />
  );
}

export function WarningPdfButton({
  letter,
  verifyBase,
}: {
  letter: WarningLetter;
  verifyBase: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void import("../warning-pdf")
          .then(({ downloadWarningPdf }) => downloadWarningPdf(letter, verifyBase))
          .catch(() => {
            toast.error("PDF surat peringatan gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh SP"}
    </Button>
  );
}
