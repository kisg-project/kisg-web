"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  Comment01Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  CHECKLIST_KINDS,
  CHECKLIST_KIND_LABEL,
  CHECKLIST_PARTIES,
  CHECKLIST_PARTY_LABEL,
  EXIT_REASONS,
  EXIT_REASON_LABEL,
  OFFBOARDING_REASONS,
  OFFBOARDING_REASON_LABEL,
  type ChecklistKind,
} from "@/config/onboarding";
import {
  cancelChecklistAction,
  deleteTemplateAction,
  saveExitInterviewAction,
  saveTemplateAction,
  startOffboardingAction,
} from "../actions";
import type { Checklist, ChecklistBoard, ChecklistTemplate, ExitInterview } from "../queries";
import {
  cancelChecklistSchema,
  exitInterviewSchema,
  startOffboardingSchema,
  templateSchema,
} from "../schemas";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function dueLabel(kind: ChecklistKind, days: number): string {
  const base = kind === "onboarding" ? "hari masuk" : "hari terakhir";
  if (days === 0) return `Saat ${base}`;
  return days > 0
    ? `${String(days)} hari setelah ${base}`
    : `${String(-days)} hari sebelum ${base}`;
}

function TemplateItemDialog({ kind, item }: { kind: ChecklistKind; item?: ChecklistTemplate }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [party, setParty] = useState("");
  const [days, setDays] = useState(0);
  const [direction, setDirection] = useState("setelah");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(item ? "Tugas template diperbarui." : "Tugas template ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveTemplateAction, {
    onSuccess: done,
  });
  const name = item ? `Ubah tugas ${item.title}` : `Tambah tugas ${CHECKLIST_KIND_LABEL[kind]}`;
  const parties =
    item?.systemKey === "exit_interview" ? (["karyawan"] as const) : CHECKLIST_PARTIES;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setTitle(item?.title ?? "");
          setDescription(item?.description ?? "");
          setParty(item?.party ?? "");
          setDays(Math.abs(item?.dueDays ?? 0));
          setDirection((item?.dueDays ?? 0) < 0 ? "sebelum" : "setelah");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={item ? "Ubah tugas" : "Tambah tugas"}
      description={CHECKLIST_KIND_LABEL[kind]}
      icon={item ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        item ? (
          <Button type="button" size="sm" variant="ghost">
            <Icon icon={PencilEdit01Icon} size={16} />
            <span className="sr-only">{name}</span>
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah tugas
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
          const dueDays = direction === "sebelum" ? -days : days;
          const input = { id: item?.id ?? null, kind, title, description, party, dueDays };
          const check = templateSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, party: check.data.party });
        }}
      >
        <TextField
          label="Nama tugas"
          value={title}
          error={errors.title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <Choice
          id={`template-pihak-${item?.id ?? kind}`}
          label="Dikerjakan oleh"
          value={party}
          onChange={setParty}
          error={errors.party}
          options={parties.map((value) => ({ value, label: CHECKLIST_PARTY_LABEL[value] }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`template-tenggat-${item?.id ?? kind}`}>Tenggat (hari)</Label>
            <NumberInput
              id={`template-tenggat-${item?.id ?? kind}`}
              value={days}
              aria-invalid={errors.dueDays ? true : undefined}
              onValueChange={setDays}
            />
            {errors.dueDays ? <p className="text-xs text-destructive">{errors.dueDays}</p> : null}
          </div>
          <Choice
            id={`template-arah-${item?.id ?? kind}`}
            label={kind === "onboarding" ? "Dari hari masuk" : "Dari hari terakhir"}
            value={direction}
            onChange={setDirection}
            options={[
              { value: "sebelum", label: "Sebelum" },
              { value: "setelah", label: "Setelah" },
            ]}
          />
        </div>
        <NoteField
          id={`template-keterangan-${item?.id ?? kind}`}
          label="Keterangan (opsional)"
          value={description}
          onChange={setDescription}
          error={errors.description}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan tugas"
        />
      </form>
    </FormDialog>
  );
}

function DeleteTemplateButton({ item }: { item: ChecklistTemplate }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Tugas template dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(deleteTemplateAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Hapus tugas ${item.title}?`}
      description="Checklist yang sudah berjalan tidak berubah."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: item.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="ghost">
          <Icon icon={Delete02Icon} size={16} />
          <span className="sr-only">Hapus tugas {item.title}</span>
        </Button>
      }
    />
  );
}

export function TemplateDialog({ templates }: { templates: ChecklistTemplate[] }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ChecklistKind>("onboarding");
  const items = templates.filter((item) => item.kind === kind);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Template checklist"
      description="Tugas yang otomatis dibuat untuk karyawan baru dan karyawan yang berhenti."
      icon={Settings02Icon}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={16} />
          Atur template
        </Button>
      }
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Jenis template" className="flex gap-2">
            {CHECKLIST_KINDS.map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={kind === value ? "default" : "outline"}
                aria-pressed={kind === value}
                onClick={() => {
                  setKind(value);
                }}
              >
                {CHECKLIST_KIND_LABEL[value]}
              </Button>
            ))}
          </div>
          <TemplateItemDialog kind={kind} />
        </div>
        <ul aria-label={`Template ${CHECKLIST_KIND_LABEL[kind]}`} className="grid gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              aria-label={item.title}
              className="flex items-start gap-2 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {CHECKLIST_PARTY_LABEL[item.party]},{" "}
                  {dueLabel(item.kind, item.dueDays).toLowerCase()}
                </p>
              </div>
              {item.systemKey ? <Badge variant="outline">Otomatis</Badge> : null}
              <TemplateItemDialog kind={kind} item={item} />
              {item.systemKey ? null : <DeleteTemplateButton item={item} />}
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => {
              setOpen(false);
            }}
          >
            Tutup
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

export function StartOffboardingDialog({
  staff,
  today,
}: {
  staff: ChecklistBoard["staff"];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [reason, setReason] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Offboarding dimulai. Pihak terkait diberi tahu.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(startOffboardingAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setReason("");
          setLastDay("");
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Mulai offboarding"
      description="Akun dinonaktifkan otomatis setelah hari kerja terakhir dan semua tugas selesai."
      icon={UserRemove01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={UserRemove01Icon} size={16} />
          Mulai offboarding
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Mulai offboarding"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { userId, reason, lastDay, note };
          const check = startOffboardingSchema.safeParse(input);
          const issues = check.success ? {} : issuesByField(check.error.issues);
          if (lastDay && lastDay < today)
            issues.lastDay = "Hari kerja terakhir paling cepat hari ini.";
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors(issues);
            return;
          }
          setErrors({});
          execute({ ...input, reason: check.data.reason });
        }}
      >
        <Choice
          id="offboarding-karyawan"
          label="Karyawan"
          value={userId}
          onChange={setUserId}
          error={errors.userId}
          options={staff.map((person) => ({ value: person.id, label: person.name }))}
        />
        <Choice
          id="offboarding-alasan"
          label="Alasan berhenti"
          value={reason}
          onChange={setReason}
          error={errors.reason}
          options={OFFBOARDING_REASONS.map((value) => ({
            value,
            label: OFFBOARDING_REASON_LABEL[value],
          }))}
        />
        <TextField
          label="Hari kerja terakhir"
          type="date"
          min={today}
          value={lastDay}
          error={errors.lastDay}
          onChange={(event) => {
            setLastDay(event.target.value);
          }}
        />
        <NoteField
          id="offboarding-catatan"
          label="Catatan (opsional)"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Mulai offboarding"
        />
      </form>
    </FormDialog>
  );
}

const RATINGS = [
  { value: "5", label: "5, sangat baik" },
  { value: "4", label: "4, baik" },
  { value: "3", label: "3, cukup" },
  { value: "2", label: "2, kurang" },
  { value: "1", label: "1, sangat kurang" },
];

export function ExitInterviewDialog({
  checklist,
  existing,
}: {
  checklist: Checklist;
  existing: ExitInterview | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [rating, setRating] = useState("");
  const [wouldReturn, setWouldReturn] = useState("");
  const [liked, setLiked] = useState("");
  const [improve, setImprove] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Exit interview disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveExitInterviewAction, {
    onSuccess: done,
  });
  const title = `Exit interview ${checklist.name}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setReason(existing?.reason ?? "");
          setRating(existing ? String(existing.rating) : "");
          setWouldReturn(existing ? (existing.wouldReturn ? "ya" : "tidak") : "");
          setLiked(existing?.liked ?? "");
          setImprove(existing?.improve ?? "");
          setNotes(existing?.notes ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Exit interview"
      description="Jawaban hanya dibaca owner dan HR."
      icon={Comment01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant={existing ? "outline" : "default"}>
          <Icon icon={Comment01Icon} size={16} />
          {existing ? "Ubah exit interview" : "Isi exit interview"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            checklistId: checklist.id,
            reason,
            rating: rating ? Number(rating) : Number.NaN,
            wouldReturn: wouldReturn === "" ? undefined : wouldReturn === "ya",
            liked,
            improve,
            notes,
          };
          const check = exitInterviewSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({
            ...input,
            reason: check.data.reason,
            rating: check.data.rating,
            wouldReturn: check.data.wouldReturn,
          });
        }}
      >
        <Choice
          id={`exit-alasan-${checklist.id}`}
          label="Alasan utama berhenti"
          value={reason}
          onChange={setReason}
          error={errors.reason}
          options={EXIT_REASONS.map((value) => ({ value, label: EXIT_REASON_LABEL[value] }))}
        />
        <Choice
          id={`exit-nilai-${checklist.id}`}
          label="Nilai pengalaman kerja"
          value={rating}
          onChange={setRating}
          error={errors.rating}
          options={RATINGS}
        />
        <Choice
          id={`exit-kembali-${checklist.id}`}
          label="Bersedia bekerja lagi di KIS"
          value={wouldReturn}
          onChange={setWouldReturn}
          error={errors.wouldReturn}
          options={[
            { value: "ya", label: "Ya" },
            { value: "tidak", label: "Tidak" },
          ]}
        />
        <NoteField
          id={`exit-suka-${checklist.id}`}
          label="Yang paling disukai (opsional)"
          value={liked}
          onChange={setLiked}
          error={errors.liked}
        />
        <NoteField
          id={`exit-perbaiki-${checklist.id}`}
          label="Yang perlu diperbaiki (opsional)"
          value={improve}
          onChange={setImprove}
          error={errors.improve}
        />
        <NoteField
          id={`exit-catatan-${checklist.id}`}
          label="Catatan lain (opsional)"
          value={notes}
          onChange={setNotes}
          error={errors.notes}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan jawaban"
        />
      </form>
    </FormDialog>
  );
}

export function CancelChecklistDialog({ checklist }: { checklist: Checklist }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(`${CHECKLIST_KIND_LABEL[checklist.kind]} dibatalkan.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelChecklistAction, {
    onSuccess: done,
  });
  const title = `Batalkan ${CHECKLIST_KIND_LABEL[checklist.kind].toLowerCase()} ${checklist.name}`;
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
      title={`Batalkan ${CHECKLIST_KIND_LABEL[checklist.kind].toLowerCase()}?`}
      description={
        checklist.kind === "offboarding"
          ? "Akun tetap aktif dan tidak dinonaktifkan otomatis."
          : "Tugas yang belum selesai tidak lagi diingatkan."
      }
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { checklistId: checklist.id, note };
          const check = cancelChecklistSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <NoteField
          id={`batal-checklist-${checklist.id}`}
          label="Alasan pembatalan"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ya, batalkan"
          tone="danger"
        />
      </form>
    </FormDialog>
  );
}
