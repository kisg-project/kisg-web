"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
  WorkHistoryIcon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { OVERTIME_ROUND_LABEL, OVERTIME_ROUND_OPTIONS } from "@/config/overtime";
import {
  cancelOvertimeAction,
  requestOvertimeAction,
  saveOvertimeSettingsAction,
} from "../actions";
import { overtimeRequestSchema, overtimeSettingsSchema } from "../schemas";
import type { OvertimeBoard, OvertimeRequest, OvertimeSettings } from "../types";
import { minutesLabel, overtimeRange, timeOfDayWIB } from "../utils";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function OvertimeRequestDialog({
  board,
  forOthers,
  item,
}: {
  board: OvertimeBoard;
  forOthers: boolean;
  item?: OvertimeRequest;
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [workDate, setWorkDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(
    item
      ? "Pengajuan lembur diubah."
      : forOthers
        ? "Lembur diajukan untuk karyawan."
        : "Pengajuan lembur terkirim.",
    () => {
      setOpen(false);
    },
  );
  const { execute, isExecuting, result, reset } = useAction(requestOvertimeAction, {
    onSuccess: done,
  });
  const ready = Boolean(workDate && TIME.test(startTime) && TIME.test(endTime));
  const range = ready && startTime !== endTime ? overtimeRange(workDate, startTime, endTime) : null;
  const nextDay = range ? range.endsAt.slice(0, 10) !== workDate : false;
  const prefix = item ? `lembur-${item.id}` : forOthers ? "lembur-tim" : "lembur-saya";

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUserId("");
          setWorkDate(item?.workDate ?? board.today);
          setStartTime(item ? timeOfDayWIB(item.startsAt) : "");
          setEndTime(item ? timeOfDayWIB(item.endsAt) : "");
          setReason(item?.reason ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={item ? `Ubah ${item.number}` : forOthers ? "Lembur untuk karyawan" : "Ajukan lembur"}
      description="Pengajuan diteruskan ke penyetuju sesuai alur persetujuan."
      icon={item ? PencilEdit01Icon : WorkHistoryIcon}
      busy={isExecuting}
      trigger={
        item ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm" variant={forOthers ? "outline" : "default"}>
            <Icon icon={PlusSignIcon} size={16} />
            {forOthers ? "Lembur untuk karyawan" : "Ajukan lembur"}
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
              ? "Ajukan lembur untuk karyawan"
              : "Ajukan lembur"
        }
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const issues: Record<string, string> = {};
          if (forOthers && !item && !userId) issues.userId = "Pilih karyawan.";
          const check = overtimeRequestSchema.safeParse({
            id: item?.id ?? null,
            userId: forOthers && !item ? userId || null : null,
            workDate,
            startTime,
            endTime,
            reason,
          });
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors({ ...(check.success ? {} : issuesByField(check.error.issues)), ...issues });
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        {forOthers && !item ? (
          <Choice
            id={`${prefix}-karyawan`}
            label="Karyawan"
            value={userId}
            options={board.team.map((entry) => ({
              value: entry.userId,
              label: `${entry.fullName}, ${entry.nip}`,
            }))}
            error={errors.userId}
            onChange={setUserId}
          />
        ) : null}
        <TextField
          label="Tanggal lembur"
          type="date"
          value={workDate}
          error={errors.workDate}
          onChange={(event) => {
            setWorkDate(event.target.value);
          }}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Jam mulai"
            type="time"
            value={startTime}
            error={errors.startTime}
            onChange={(event) => {
              setStartTime(event.target.value);
            }}
          />
          <TextField
            label="Jam selesai"
            type="time"
            value={endTime}
            error={errors.endTime}
            onChange={(event) => {
              setEndTime(event.target.value);
            }}
          />
        </div>
        {range ? (
          <p role="status" className="rounded-lg bg-(--band-soft) px-3 py-2 text-[0.8125rem]">
            {`Lembur ${minutesLabel(range.minutes)}${nextDay ? ", selesai besok harinya" : ""}.`}
          </p>
        ) : null}
        <NoteField
          id={`${prefix}-pekerjaan`}
          label="Pekerjaan lembur"
          value={reason}
          error={errors.reason}
          onChange={setReason}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          busyLabel="Mengirim"
          saveLabel={item ? "Simpan" : "Ajukan"}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function CancelOvertimeDialog({
  item,
  needsNote,
}: {
  item: OvertimeRequest;
  needsNote: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const done = useDone("Pengajuan lembur dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelOvertimeAction, {
    onSuccess: done,
  });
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
            ? "Lembur batal dan tidak dihitung di gaji."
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
      description="Lembur batal, tidak dihitung di gaji, dan karyawan mendapat pemberitahuan."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={trigger}
    >
      <form
        noValidate
        aria-label={`Batalkan lembur ${item.number}`}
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
          id={`batal-lembur-${item.id}`}
          label="Alasan pembatalan"
          value={note}
          error={error}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone="danger"
          saveLabel="Batalkan lembur"
          busyLabel="Membatalkan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

const toHours = (minutes: number) =>
  String(Math.round((minutes / 60) * 100) / 100).replace(".", ",");
const toMinutes = (value: string) => {
  const trimmed = value.trim().replace(",", ".");
  return trimmed === "" ? Number.NaN : Math.round(Number(trimmed) * 60);
};

export function OvertimeSettingsDialog({ settings }: { settings: OvertimeSettings }) {
  const [open, setOpen] = useState(false);
  const [workday, setWorkday] = useState("");
  const [weekly, setWeekly] = useState("");
  const [restDay, setRestDay] = useState("");
  const [round, setRound] = useState("");
  const [before, setBefore] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Aturan lembur disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveOvertimeSettingsAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setWorkday(toHours(settings.workdayMaxMinutes));
          setWeekly(toHours(settings.weeklyMaxMinutes));
          setRestDay(toHours(settings.restDayMaxMinutes));
          setRound(String(settings.roundMinutes));
          setBefore(settings.requestBefore);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Aturan lembur"
      description="Berlaku untuk pengajuan berikutnya."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={16} />
          Aturan lembur
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan lembur"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = overtimeSettingsSchema.safeParse({
            workdayMaxMinutes: toMinutes(workday),
            weeklyMaxMinutes: toMinutes(weekly),
            restDayMaxMinutes: toMinutes(restDay),
            roundMinutes: Number(round),
            requestBefore: before,
          });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Paling lama di hari kerja (jam)"
            inputMode="decimal"
            value={workday}
            error={errors.workdayMaxMinutes}
            onChange={(event) => {
              setWorkday(event.target.value);
            }}
          />
          <TextField
            label="Paling lama seminggu (jam)"
            inputMode="decimal"
            value={weekly}
            error={errors.weeklyMaxMinutes}
            onChange={(event) => {
              setWeekly(event.target.value);
            }}
          />
          <TextField
            label="Paling lama di hari libur (jam)"
            inputMode="decimal"
            value={restDay}
            error={errors.restDayMaxMinutes}
            onChange={(event) => {
              setRestDay(event.target.value);
            }}
          />
          <Choice
            id="aturan-lembur-pembulatan"
            label="Pembulatan jam dibayar"
            value={round}
            options={OVERTIME_ROUND_OPTIONS.map((value) => ({
              value: String(value),
              label: OVERTIME_ROUND_LABEL[value],
            }))}
            error={errors.roundMinutes}
            onChange={setRound}
          />
        </div>
        <label
          htmlFor="aturan-lembur-sebelum"
          className="flex min-h-11 items-center gap-3 text-[0.8125rem]"
        >
          <Checkbox
            id="aturan-lembur-sebelum"
            checked={before}
            onCheckedChange={(value) => {
              setBefore(value === true);
            }}
          />
          Karyawan mengajukan sebelum jam mulai lembur
        </label>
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
