"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  Download04Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  SentIcon,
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
import { CHANGE_KINDS, CHANGE_KIND_LABEL, type ChangeKind } from "@/config/employment-changes";
import { formatRupiah } from "@/lib/format";
import { cancelChangeAction, saveChangeAction, submitChangeAction } from "../actions";
import type { ChangeBoard, ChangeCandidate } from "../queries";
import { changeSchema } from "../schemas";
import type { EmploymentChange } from "../types";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function isKind(value: string): value is ChangeKind {
  return (CHANGE_KINDS as readonly string[]).includes(value);
}

function Toggle({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => {
          onChange(value === true);
        }}
      />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}

function Money({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  error?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NumberInput
        id={id}
        prefix="Rp"
        value={value}
        aria-invalid={error ? true : undefined}
        onValueChange={onChange}
      />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function current(person: ChangeCandidate | undefined): string | null {
  if (!person) return null;
  return [
    person.position ?? "Tanpa jabatan",
    person.location,
    person.manager ? `atasan ${person.manager}` : null,
    person.baseSalary === null ? "belum ada gaji" : `gaji ${formatRupiah(person.baseSalary)}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function ChangeFormDialog({
  board,
  change,
  today,
}: {
  board: ChangeBoard;
  change?: EmploymentChange;
  today: string;
}) {
  const key = change?.id ?? "baru";
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [kind, setKind] = useState("");
  const [effectiveOn, setEffectiveOn] = useState("");
  const [changePosition, setChangePosition] = useState(false);
  const [toPositionId, setToPositionId] = useState("");
  const [changeLocation, setChangeLocation] = useState(false);
  const [toLocationId, setToLocationId] = useState("");
  const [changeManager, setChangeManager] = useState(false);
  const [toManagerId, setToManagerId] = useState("");
  const [changeSalary, setChangeSalary] = useState(false);
  const [baseSalary, setBaseSalary] = useState(0);
  const [allowance, setAllowance] = useState(0);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(change ? "Mutasi diperbarui." : "Draf mutasi dibuat.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveChangeAction, {
    onSuccess: done,
  });
  const choices = board.candidates.filter(
    (person) => !person.hasOpen || person.userId === change?.userId,
  );
  const person = board.candidates.find((item) => item.userId === userId);
  const salaryOnly = kind === "penyesuaian_gaji";
  const positionForced = kind === "promosi" || kind === "demosi";
  const showPosition = !salaryOnly && (positionForced || changePosition);
  const showSalary = salaryOnly || changeSalary;
  const level = person?.positionLevel ?? null;
  const positions = board.positions.filter((item) => {
    if (item.value === person?.positionId) return false;
    if (level === null || item.level === undefined) return true;
    if (kind === "promosi") return item.level < level;
    if (kind === "demosi") return item.level > level;
    return true;
  });
  const pickPerson = (id: string) => {
    setUserId(id);
    const next = board.candidates.find((item) => item.userId === id);
    setBaseSalary(next?.baseSalary ?? 0);
    setAllowance(next?.allowance ?? 0);
    setToPositionId("");
    setToLocationId("");
    setToManagerId("");
  };
  const name = change ? `Ubah mutasi ${change.number}` : "Ajukan mutasi";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setErrors({});
          reset();
          setUserId(change?.userId ?? "");
          setKind(change?.kind ?? "");
          setEffectiveOn(change?.effectiveOn ?? "");
          setChangePosition(change?.changePosition ?? false);
          setToPositionId(change?.toPositionId ?? "");
          setChangeLocation(change?.changeLocation ?? false);
          setToLocationId(change?.toLocationId ?? "");
          setChangeManager(change?.changeManager ?? false);
          setToManagerId(change?.toManagerId ?? "");
          setChangeSalary(change?.changeSalary ?? false);
          setBaseSalary(change?.toBaseSalary ?? 0);
          setAllowance(change?.toAllowance ?? 0);
          setReason(change?.reason ?? "");
          setNote(change?.note ?? "");
        }
        setOpen(next);
      }}
      title={change ? "Ubah mutasi" : "Mutasi, promosi, atau gaji"}
      description="Berlaku setelah disetujui Direktur Utama."
      icon={change ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        change ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Buat pengajuan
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
          const input = {
            id: change?.id ?? null,
            userId,
            kind,
            effectiveOn,
            changePosition: showPosition,
            toPositionId: showPosition ? toPositionId || null : null,
            changeLocation: !salaryOnly && changeLocation,
            toLocationId: !salaryOnly && changeLocation ? toLocationId || null : null,
            changeManager: !salaryOnly && changeManager,
            toManagerId: !salaryOnly && changeManager ? toManagerId || null : null,
            changeSalary: showSalary,
            toBaseSalary: showSalary ? baseSalary : null,
            toAllowance: showSalary ? allowance : null,
            reason,
            note,
          };
          const check = changeSchema.safeParse(input);
          if (!check.success || !isKind(kind)) {
            setErrors(
              check.success
                ? { kind: "Pilih jenis perubahan." }
                : issuesByField(check.error.issues),
            );
            return;
          }
          setErrors({});
          execute({ ...input, kind });
        }}
      >
        {change ? (
          <p className="text-sm font-medium">{change.fullName}</p>
        ) : (
          <Choice
            id="mutasi-karyawan"
            label="Karyawan"
            value={userId}
            onChange={pickPerson}
            error={errors.userId}
            options={choices.map((item) => ({
              value: item.userId,
              label: `${item.name}, ${item.nip}`,
            }))}
          />
        )}
        {person ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-xs [overflow-wrap:anywhere] text-muted-foreground">
            Saat ini: {current(person)}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`mutasi-jenis-${key}`}
            label="Jenis"
            value={kind}
            onChange={(value) => {
              setKind(value);
              setToPositionId("");
            }}
            error={errors.kind}
            options={CHANGE_KINDS.map((value) => ({ value, label: CHANGE_KIND_LABEL[value] }))}
          />
          <TextField
            label="Berlaku mulai"
            type="date"
            min={today}
            value={effectiveOn}
            error={errors.effectiveOn}
            onChange={(event) => {
              setEffectiveOn(event.target.value);
            }}
          />
        </div>
        {kind && !salaryOnly ? (
          <div role="group" aria-label="Yang berubah" className="grid gap-1 sm:grid-cols-2">
            <Toggle
              id={`mutasi-ubah-jabatan-${key}`}
              label="Jabatan"
              checked={showPosition}
              disabled={positionForced}
              onChange={setChangePosition}
            />
            <Toggle
              id={`mutasi-ubah-lokasi-${key}`}
              label="Lokasi kerja"
              checked={changeLocation}
              onChange={setChangeLocation}
            />
            <Toggle
              id={`mutasi-ubah-atasan-${key}`}
              label="Atasan langsung"
              checked={changeManager}
              onChange={setChangeManager}
            />
            <Toggle
              id={`mutasi-ubah-gaji-${key}`}
              label="Gaji"
              checked={changeSalary}
              onChange={setChangeSalary}
            />
          </div>
        ) : null}
        {showPosition ? (
          <Choice
            id={`mutasi-jabatan-${key}`}
            label="Jabatan baru"
            value={toPositionId}
            onChange={setToPositionId}
            error={errors.toPositionId}
            options={positions}
          />
        ) : null}
        {!salaryOnly && changeLocation ? (
          <Choice
            id={`mutasi-lokasi-${key}`}
            label="Lokasi kerja baru"
            value={toLocationId}
            onChange={setToLocationId}
            error={errors.toLocationId}
            options={board.locations.filter((item) => item.value !== person?.locationId)}
          />
        ) : null}
        {!salaryOnly && changeManager ? (
          <Choice
            id={`mutasi-atasan-${key}`}
            label="Atasan baru"
            value={toManagerId}
            onChange={setToManagerId}
            error={errors.toManagerId}
            options={board.managers.filter(
              (item) => item.value !== userId && item.value !== person?.managerId,
            )}
          />
        ) : null}
        {showSalary ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Money
              id={`mutasi-gaji-${key}`}
              label="Gaji pokok baru"
              value={baseSalary}
              error={errors.toBaseSalary}
              onChange={setBaseSalary}
            />
            <Money
              id={`mutasi-tunjangan-${key}`}
              label="Tunjangan tetap baru"
              value={allowance}
              error={errors.toAllowance}
              onChange={setAllowance}
            />
          </div>
        ) : null}
        <NoteField
          id={`mutasi-alasan-${key}`}
          label="Alasan"
          value={reason}
          onChange={setReason}
          error={errors.reason}
        />
        <NoteField
          id={`mutasi-catatan-${key}`}
          label="Catatan internal (opsional)"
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
          saveLabel="Simpan draf"
        />
      </form>
    </FormDialog>
  );
}

export function SubmitChangeButton({ change }: { change: EmploymentChange }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Mutasi diajukan untuk disetujui.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(submitChangeAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Ajukan ${change.number}?`}
      description="Isi pengajuan terkunci sampai diputuskan."
      confirmLabel="Ajukan"
      busyLabel="Mengajukan"
      icon={SentIcon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: change.id });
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

export function CancelChangeDialog({ change }: { change: EmploymentChange }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Mutasi dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelChangeAction, {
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
      title={`Batalkan ${change.number}?`}
      description="Perubahan tidak akan diterapkan."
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
        aria-label={`Batalkan mutasi ${change.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setErrors({ note: "Tulis alasan pembatalan minimal 5 karakter." });
            return;
          }
          setErrors({});
          execute({ id: change.id, note });
        }}
      >
        <NoteField
          id={`batal-mutasi-${change.id}`}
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

export function ChangePdfButton({
  change,
  verifyBase,
}: {
  change: EmploymentChange;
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
        void import("../change-pdf")
          .then(({ downloadChangePdf }) => downloadChangePdf(change, verifyBase))
          .catch(() => {
            toast.error("PDF surat keputusan gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh SK"}
    </Button>
  );
}
