"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Upload04Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EMPLOYEE_DOCUMENT_MAX_BYTES } from "@/config/hr";
import {
  TRAINING_ATTENDANCES,
  TRAINING_ATTENDANCE_LABEL,
  TRAINING_KINDS,
  TRAINING_KIND_LABEL,
  TRAINING_RESULTS,
  TRAINING_RESULT_LABEL,
  type TrainingAttendance,
  type TrainingKind,
  type TrainingResult,
} from "@/config/trainings";
import { compressImage } from "@/lib/image";
import {
  addTrainingCertificateAction,
  cancelTrainingRequestAction,
  closeTrainingAction,
  recordTrainingResultAction,
  saveTrainingProgramAction,
  setTrainingParticipantsAction,
  submitTrainingRequestAction,
} from "../actions";
import {
  closeTrainingSchema,
  trainingCertificateSchema,
  trainingParticipantsSchema,
  trainingProgramSchema,
  trainingRequestSchema,
  trainingResultSchema,
} from "../schemas";
import type {
  TrainingBoard,
  TrainingParticipant,
  TrainingProgram,
  TrainingRequest,
} from "../types";
import { parseScore } from "../utils";

const BERKAS_PATH = "/portal/akun/berkas";
const NO_CERTIFICATE = "tanpa";

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal") ? BERKAS_PATH : "/akun/berkas";
}

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

const isKind = (value: string): value is TrainingKind =>
  (TRAINING_KINDS as readonly string[]).includes(value);
const isAttendance = (value: string): value is TrainingAttendance =>
  (TRAINING_ATTENDANCES as readonly string[]).includes(value);
const isResult = (value: string): value is TrainingResult =>
  (TRAINING_RESULTS as readonly string[]).includes(value);

const KIND_OPTIONS = TRAINING_KINDS.map((value) => ({
  value,
  label: TRAINING_KIND_LABEL[value],
}));

interface Fields {
  title: string;
  kind: string;
  organizer: string;
  location: string;
  startsOn: string;
  endsOn: string;
  cost: number;
}

function TrainingFields({
  prefix,
  fields,
  errors,
  onChange,
}: {
  prefix: string;
  fields: Fields;
  errors: Record<string, string>;
  onChange: (patch: Partial<Fields>) => void;
}) {
  return (
    <>
      <TextField
        label="Nama pelatihan"
        value={fields.title}
        maxLength={120}
        error={errors.title}
        onChange={(event) => {
          onChange({ title: event.target.value });
        }}
      />
      <Choice
        id={`${prefix}-jenis`}
        label="Jenis pelatihan"
        value={fields.kind}
        options={KIND_OPTIONS}
        error={errors.kind}
        onChange={(value) => {
          onChange({ kind: value });
        }}
      />
      <TextField
        label="Penyelenggara"
        value={fields.organizer}
        maxLength={120}
        error={errors.organizer}
        onChange={(event) => {
          onChange({ organizer: event.target.value });
        }}
      />
      <TextField
        label="Tempat"
        value={fields.location}
        maxLength={160}
        hint="Boleh dikosongkan, misalnya untuk pelatihan daring."
        error={errors.location}
        onChange={(event) => {
          onChange({ location: event.target.value });
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Tanggal mulai"
          type="date"
          value={fields.startsOn}
          error={errors.startsOn}
          onChange={(event) => {
            onChange({ startsOn: event.target.value });
          }}
        />
        <TextField
          label="Tanggal selesai"
          type="date"
          value={fields.endsOn}
          error={errors.endsOn}
          onChange={(event) => {
            onChange({ endsOn: event.target.value });
          }}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${prefix}-biaya`}>Biaya per orang</Label>
        <NumberInput
          id={`${prefix}-biaya`}
          prefix="Rp"
          value={fields.cost}
          onValueChange={(value) => {
            onChange({ cost: Number.isNaN(value) ? 0 : value });
          }}
        />
        {errors.cost ? <p className="text-xs text-destructive">{errors.cost}</p> : null}
      </div>
    </>
  );
}

const emptyFields = (program?: TrainingProgram | TrainingRequest): Fields => ({
  title: program?.title ?? "",
  kind: program?.kind ?? "",
  organizer: program?.organizer ?? "",
  location: program?.location ?? "",
  startsOn: program?.startsOn ?? "",
  endsOn: program?.endsOn ?? "",
  cost: program ? ("costPerPerson" in program ? program.costPerPerson : program.cost) : 0,
});

export function TrainingProgramDialog({
  board,
  program,
}: {
  board: TrainingBoard;
  program?: TrainingProgram;
}) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<Fields>(emptyFields(program));
  const [description, setDescription] = useState("");
  const [certificate, setCertificate] = useState(NO_CERTIFICATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(program ? "Pelatihan diperbarui." : "Pelatihan ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveTrainingProgramAction, {
    onSuccess: done,
  });
  const prefix = `pelatihan-${program?.id ?? "baru"}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setFields(emptyFields(program));
          setDescription(program?.description ?? "");
          setCertificate(program?.certificateTypeId ?? NO_CERTIFICATE);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={program ? "Ubah pelatihan" : "Pelatihan"}
      description="Peserta dipilih setelah pelatihan disimpan."
      icon={program ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        program ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah pelatihan
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={program ? `Ubah pelatihan ${program.title}` : "Tambah pelatihan"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            id: program?.id ?? null,
            ...fields,
            description,
            certificateTypeId: certificate === NO_CERTIFICATE ? null : certificate,
          };
          const check = trainingProgramSchema.safeParse(input);
          if (!check.success || !isKind(fields.kind)) {
            setErrors(
              check.success
                ? { kind: "Pilih jenis pelatihan." }
                : issuesByField(check.error.issues),
            );
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TrainingFields
          prefix={prefix}
          fields={fields}
          errors={errors}
          onChange={(patch) => {
            setFields((current) => ({ ...current, ...patch }));
          }}
        />
        <Choice
          id={`${prefix}-sertifikat`}
          label="Sertifikat yang didapat"
          value={certificate}
          options={[
            { value: NO_CERTIFICATE, label: "Tanpa jenis sertifikat" },
            ...board.certificateTypes.map((item) => ({ value: item.id, label: item.name })),
          ]}
          onChange={setCertificate}
        />
        <NoteField
          id={`${prefix}-keterangan`}
          label="Keterangan"
          value={description}
          error={errors.description}
          onChange={setDescription}
        />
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

export function TrainingParticipantsDialog({
  board,
  program,
}: {
  board: TrainingBoard;
  program: TrainingProgram;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState<string>();
  const done = useDone("Peserta disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(setTrainingParticipantsAction, {
    onSuccess: done,
  });
  const locked = new Set(
    program.participants
      .filter((item) => item.attendance !== "terdaftar" || item.certificateDocumentId)
      .map((item) => item.userId),
  );
  const needle = query.trim().toLowerCase();
  const visible = board.candidates.filter(
    (item) =>
      !needle ||
      item.fullName.toLowerCase().includes(needle) ||
      item.nip.toLowerCase().includes(needle),
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setChosen(program.participants.map((item) => item.userId));
          setQuery("");
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={`Peserta ${program.title}`}
      description="Peserta baru menerima notifikasi jadwal pelatihan."
      icon={UserMultiple02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={UserMultiple02Icon} size={16} />
          Peserta
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Atur peserta ${program.title}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = trainingParticipantsSchema.safeParse({
            programId: program.id,
            userIds: chosen,
          });
          if (!check.success) {
            setProblem(check.error.issues[0]?.message);
            return;
          }
          setProblem(undefined);
          execute(check.data);
        }}
      >
        <TextField
          label="Cari karyawan atau NIP"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <p className="text-xs text-muted-foreground tabular-nums">
          {chosen.length} peserta dipilih
        </p>
        <fieldset className="grid max-h-80 gap-2 overflow-y-auto pr-1">
          <legend className="sr-only">Karyawan</legend>
          {visible.map((person) => {
            const id = `peserta-${program.id}-${person.userId}`;
            const fixed = locked.has(person.userId);
            return (
              <label
                key={person.userId}
                htmlFor={id}
                className="flex min-h-11 items-center gap-3 rounded-lg border border-(--line-strong) px-3 py-2 text-[0.8125rem]"
              >
                <Checkbox
                  id={id}
                  checked={chosen.includes(person.userId)}
                  disabled={fixed}
                  onCheckedChange={(value) => {
                    setChosen((current) =>
                      value === true
                        ? [...current, person.userId]
                        : current.filter((item) => item !== person.userId),
                    );
                  }}
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{person.fullName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[person.nip, person.positionTitle].filter(Boolean).join(", ")}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <ServerError message={problem ?? result.serverError} />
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

export function TrainingResultDialog({ participant }: { participant: TrainingParticipant }) {
  const [open, setOpen] = useState(false);
  const [attendance, setAttendance] = useState("");
  const [outcome, setOutcome] = useState("");
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Hasil pelatihan disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(recordTrainingResultAction, {
    onSuccess: done,
  });
  const present = attendance === "hadir";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAttendance(participant.attendance === "terdaftar" ? "" : participant.attendance);
          setOutcome(participant.result ?? "");
          setScore(participant.score === null ? "" : String(participant.score));
          setNote(participant.note ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Hasil ${participant.fullName}`}
      description="Kehadiran dan nilai tampil di riwayat pelatihan karyawan."
      icon={CheckmarkCircle02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          Catat hasil
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Catat hasil ${participant.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            participantId: participant.id,
            attendance,
            result: present && isResult(outcome) ? outcome : null,
            score: present ? parseScore(score) : null,
            note,
          };
          const check = trainingResultSchema.safeParse(input);
          if (!check.success || !isAttendance(attendance)) {
            setErrors(
              check.success
                ? { attendance: "Pilih kehadiran." }
                : issuesByField(check.error.issues),
            );
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <Choice
          id={`hasil-hadir-${participant.id}`}
          label="Kehadiran"
          value={attendance}
          options={(["hadir", "tidak_hadir"] as const).map((value) => ({
            value,
            label: TRAINING_ATTENDANCE_LABEL[value],
          }))}
          error={errors.attendance}
          onChange={setAttendance}
        />
        {present ? (
          <>
            <Choice
              id={`hasil-lulus-${participant.id}`}
              label="Hasil"
              value={outcome}
              options={TRAINING_RESULTS.map((value) => ({
                value,
                label: TRAINING_RESULT_LABEL[value],
              }))}
              error={errors.result}
              onChange={setOutcome}
            />
            <TextField
              label="Nilai (0 sampai 100)"
              inputMode="decimal"
              value={score}
              hint="Boleh dikosongkan."
              error={errors.score}
              onChange={(event) => {
                setScore(event.target.value.replace(/[^\d.,]/g, "").slice(0, 6));
              }}
            />
          </>
        ) : null}
        <NoteField
          id={`hasil-catatan-${participant.id}`}
          label="Catatan"
          value={note}
          error={errors.note}
          onChange={setNote}
        />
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

export function TrainingCertificateDialog({
  participant,
  program,
}: {
  participant: TrainingParticipant;
  program: TrainingProgram;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [number, setNumber] = useState("");
  const [issuedOn, setIssuedOn] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const done = useDone("Sertifikat pelatihan tersimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(addTrainingCertificateAction, {
    onSuccess: done,
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    const draft = {
      participantId: participant.id,
      path: `${participant.userId}/cek`,
      mimeType: "application/pdf" as const,
      size: 1,
      number,
      issuedOn,
      expiresOn,
    };
    const check = trainingCertificateSchema.safeParse(draft);
    if (!check.success) {
      setErrors(issuesByField(check.error.issues));
      return;
    }
    setErrors({});
    if (!file) {
      setProblem("Pilih foto atau PDF sertifikat.");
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
      body.set("karyawan", participant.userId);
      body.set("file", ready);
      const response = await fetch(uploadUrl(), { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        mimeType?: string;
        size?: number;
        message?: string;
      } | null;
      const mimeType = json?.mimeType;
      if (
        !response.ok ||
        !json?.ok ||
        !json.path ||
        !json.size ||
        (mimeType !== "application/pdf" && mimeType !== "image/webp" && mimeType !== "image/jpeg")
      ) {
        setProblem(json?.message ?? "Berkas gagal diunggah. Coba lagi.");
        return;
      }
      execute({ ...draft, path: json.path, mimeType, size: json.size });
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
          setFile(null);
          setNumber("");
          setIssuedOn("");
          setExpiresOn("");
          setErrors({});
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Unggah sertifikat pelatihan"
      description={
        program.certificateTypeName
          ? `Tersimpan sebagai ${program.certificateTypeName} di dokumen karyawan.`
          : "Tersimpan sebagai sertifikat di dokumen karyawan."
      }
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Upload04Icon} size={16} />
          Unggah sertifikat
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Unggah sertifikat ${participant.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`sertifikat-file-${participant.id}`}>File sertifikat</Label>
          <input
            ref={input}
            id={`sertifikat-file-${participant.id}`}
            type="file"
            accept="application/pdf,image/*"
            className="sr-only"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setProblem(undefined);
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              input.current?.click();
            }}
          >
            <Icon icon={Upload04Icon} size={16} />
            {file ? "Ganti berkas" : "Pilih foto atau PDF"}
          </Button>
          {file ? <p className="truncate text-xs text-muted-foreground">{file.name}</p> : null}
        </div>
        <TextField
          label="Nomor sertifikat (opsional)"
          value={number}
          maxLength={80}
          error={errors.number}
          onChange={(event) => {
            setNumber(event.target.value);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal terbit (opsional)"
            type="date"
            value={issuedOn}
            error={errors.issuedOn}
            onChange={(event) => {
              setIssuedOn(event.target.value);
            }}
          />
          <TextField
            label="Berlaku sampai (opsional)"
            type="date"
            value={expiresOn}
            error={errors.expiresOn}
            onChange={(event) => {
              setExpiresOn(event.target.value);
            }}
          />
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function CloseTrainingDialog({ program }: { program: TrainingProgram }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(
    status === "dibatalkan" ? "Pelatihan dibatalkan." : "Pelatihan diakhiri.",
    () => {
      setOpen(false);
    },
  );
  const { execute, isExecuting, result, reset } = useAction(closeTrainingAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setStatus("");
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Akhiri ${program.title}`}
      description="Pelatihan yang diakhiri tidak bisa diubah lagi."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          Akhiri
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Akhiri pelatihan ${program.title}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = closeTrainingSchema.safeParse({ id: program.id, status, note });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <Choice
          id={`tutup-${program.id}`}
          label="Akhiri sebagai"
          value={status}
          options={[
            { value: "selesai", label: "Selesai" },
            { value: "dibatalkan", label: "Dibatalkan" },
          ]}
          error={errors.status ? "Pilih selesai atau dibatalkan." : undefined}
          onChange={setStatus}
        />
        <NoteField
          id={`tutup-catatan-${program.id}`}
          label={status === "dibatalkan" ? "Alasan pembatalan" : "Catatan"}
          value={note}
          error={errors.note}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone={status === "dibatalkan" ? "danger" : "primary"}
          saveLabel="Akhiri pelatihan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function TrainingRequestDialog() {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<Fields>(emptyFields());
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const router = useRouter();
  const { execute, isExecuting, result, reset } = useAction(submitTrainingRequestAction, {
    onSuccess: ({ data }) => {
      setOpen(false);
      toast.success(
        data.status === "disetujui"
          ? "Pengajuan pelatihan disetujui."
          : "Pengajuan pelatihan terkirim.",
      );
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setFields(emptyFields());
          setReason("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Ajukan pelatihan"
      description="Disetujui atasan langsung. Pelatihan berbiaya juga disetujui Direktur Utama."
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={PlusSignIcon} size={16} />
          Ajukan pelatihan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Ajukan pelatihan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = trainingRequestSchema.safeParse({ ...fields, reason });
          if (!check.success || !isKind(fields.kind)) {
            setErrors(
              check.success
                ? { kind: "Pilih jenis pelatihan." }
                : issuesByField(check.error.issues),
            );
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TrainingFields
          prefix="pengajuan"
          fields={fields}
          errors={errors}
          onChange={(patch) => {
            setFields((current) => ({ ...current, ...patch }));
          }}
        />
        <NoteField
          id="pengajuan-alasan"
          label="Alasan dan manfaat"
          value={reason}
          error={errors.reason}
          onChange={setReason}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          saveLabel="Kirim pengajuan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function CancelTrainingRequestDialog({ request }: { request: TrainingRequest }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Pengajuan dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelTrainingRequestAction, {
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
      title={`Batalkan ${request.number}?`}
      description="Pengajuan tidak lagi menunggu persetujuan."
      confirmLabel="Ya, batalkan"
      busyLabel="Membatalkan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: request.id });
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
