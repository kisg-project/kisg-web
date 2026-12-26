"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Calendar03Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { Choice, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { GENDERS, GENDER_LABEL } from "@/config/hr";
import {
  HOLIDAY_KINDS,
  HOLIDAY_KIND_LABEL,
  LEAVE_ATTACHMENT_RULES,
  LEAVE_ATTACHMENT_RULE_LABEL,
  LEAVE_DAY_BASES,
  LEAVE_DAY_BASIS_LABEL,
} from "@/config/leave";
import { formatDateWIB } from "@/lib/format";
import {
  adjustLeaveBalanceAction,
  removeHolidayAction,
  removeLeaveTypeAction,
  saveHolidayAction,
  saveLeaveSettingsAction,
  saveLeaveTypeAction,
} from "../actions";
import { holidaySchema, leaveAdjustSchema, leaveSettingsSchema, leaveTypeSchema } from "../schemas";
import type { Holiday, LeaveEmployee, LeaveSettings, LeaveType } from "../types";
import { monthLabel } from "../utils";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

const toNumber = (value: string) =>
  value.trim() === "" ? Number.NaN : Number(value.trim().replace(",", "."));

const ALL = "semua";

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-[0.8125rem]">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => {
          onChange(value === true);
        }}
      />
      {label}
    </label>
  );
}

export function LeaveTypeDialog({ type }: { type?: LeaveType }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [usesBalance, setUsesBalance] = useState(false);
  const [paid, setPaid] = useState(true);
  const [attachmentRule, setAttachmentRule] = useState("");
  const [dayBasis, setDayBasis] = useState("");
  const [allowHalfDay, setAllowHalfDay] = useState(false);
  const [minNotice, setMinNotice] = useState("0");
  const [maxDays, setMaxDays] = useState("");
  const [gender, setGender] = useState(ALL);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(type ? "Jenis cuti disimpan." : "Jenis cuti ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveLeaveTypeAction, {
    onSuccess: done,
  });
  const prefix = `jenis-cuti-${type?.id ?? "baru"}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(type?.name ?? "");
          setDescription(type?.description ?? "");
          setUsesBalance(type?.usesBalance ?? false);
          setPaid(type?.paid ?? true);
          setAttachmentRule(type?.attachmentRule ?? "tidak");
          setDayBasis(type?.dayBasis ?? "hari_kerja");
          setAllowHalfDay(type?.allowHalfDay ?? false);
          setMinNotice(String(type?.minNoticeDays ?? 0));
          setMaxDays(type?.maxDays ? String(type.maxDays) : "");
          setGender(type?.gender ?? ALL);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={type ? `Ubah ${type.name}` : "Jenis cuti"}
      description="Pengajuan yang sudah ada tetap memakai aturan saat diajukan."
      icon={type ? PencilEdit01Icon : PlusSignIcon}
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
            Tambah jenis
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={type ? `Ubah jenis ${type.name}` : "Tambah jenis cuti"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = leaveTypeSchema.safeParse({
            id: type?.id ?? null,
            name,
            description,
            usesBalance,
            paid,
            attachmentRule,
            dayBasis,
            allowHalfDay,
            minNoticeDays: toNumber(minNotice),
            maxDays: maxDays.trim() === "" ? null : toNumber(maxDays),
            gender: gender === ALL ? null : gender,
          });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TextField
          label="Nama jenis"
          value={name}
          maxLength={60}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <TextField
          label="Keterangan (opsional)"
          value={description}
          maxLength={300}
          error={errors.description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`${prefix}-hitung`}
            label="Hitungan hari"
            value={dayBasis}
            options={LEAVE_DAY_BASES.map((value) => ({
              value,
              label: LEAVE_DAY_BASIS_LABEL[value],
            }))}
            error={errors.dayBasis}
            onChange={setDayBasis}
          />
          <Choice
            id={`${prefix}-lampiran`}
            label="Lampiran"
            value={attachmentRule}
            options={LEAVE_ATTACHMENT_RULES.map((value) => ({
              value,
              label: LEAVE_ATTACHMENT_RULE_LABEL[value],
            }))}
            error={errors.attachmentRule}
            onChange={setAttachmentRule}
          />
          <TextField
            label="Batas hari (opsional)"
            inputMode="numeric"
            value={maxDays}
            error={errors.maxDays}
            onChange={(event) => {
              setMaxDays(event.target.value);
            }}
          />
          <TextField
            label="Diajukan paling lambat (hari sebelumnya)"
            inputMode="numeric"
            value={minNotice}
            error={errors.minNoticeDays}
            onChange={(event) => {
              setMinNotice(event.target.value);
            }}
          />
          <Choice
            id={`${prefix}-gender`}
            label="Berlaku untuk"
            value={gender}
            options={[
              { value: ALL, label: "Semua karyawan" },
              ...GENDERS.map((value) => ({ value, label: GENDER_LABEL[value] })),
            ]}
            onChange={setGender}
          />
        </div>
        <div className="grid sm:grid-cols-2">
          <Toggle
            id={`${prefix}-saldo`}
            label="Memotong saldo cuti tahunan"
            checked={usesBalance}
            onChange={setUsesBalance}
          />
          <Toggle
            id={`${prefix}-dibayar`}
            label="Tetap dibayar"
            checked={paid}
            onChange={setPaid}
          />
          <Toggle
            id={`${prefix}-setengah`}
            label="Bisa setengah hari"
            checked={allowHalfDay}
            onChange={setAllowHalfDay}
          />
        </div>
        {(errors.usesBalance ?? errors.allowHalfDay) ? (
          <p className="text-xs text-destructive">{errors.usesBalance ?? errors.allowHalfDay}</p>
        ) : null}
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

export function RemoveLeaveTypeDialog({ type }: { type: LeaveType }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Jenis cuti dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removeLeaveTypeAction, {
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
      description="Pengajuan yang sudah ada tetap tersimpan."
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

export function LeaveSettingsDialog({ settings }: { settings: LeaveSettings }) {
  const [open, setOpen] = useState(false);
  const [annual, setAnnual] = useState("");
  const [eligible, setEligible] = useState("");
  const [prorate, setProrate] = useState(true);
  const [carry, setCarry] = useState("");
  const [expires, setExpires] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Aturan cuti disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveLeaveSettingsAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAnnual(String(settings.annualDays).replace(".", ","));
          setEligible(String(settings.eligibleAfterMonths));
          setProrate(settings.prorateFirstYear);
          setCarry(String(settings.carryOverMax).replace(".", ","));
          setExpires(String(settings.carryOverExpiresMonth));
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Aturan cuti tahunan"
      description="Berlaku untuk hak cuti yang dibuat setelah disimpan."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={16} />
          Aturan cuti
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan cuti tahunan"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = leaveSettingsSchema.safeParse({
            annualDays: toNumber(annual),
            eligibleAfterMonths: toNumber(eligible),
            prorateFirstYear: prorate,
            carryOverMax: toNumber(carry),
            carryOverExpiresMonth: toNumber(expires),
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
            label="Hak cuti per tahun (hari)"
            inputMode="decimal"
            value={annual}
            error={errors.annualDays}
            onChange={(event) => {
              setAnnual(event.target.value);
            }}
          />
          <TextField
            label="Berhak setelah bekerja (bulan)"
            inputMode="numeric"
            value={eligible}
            error={errors.eligibleAfterMonths}
            onChange={(event) => {
              setEligible(event.target.value);
            }}
          />
          <TextField
            label="Sisa cuti yang dibawa ke tahun berikutnya (hari)"
            inputMode="decimal"
            value={carry}
            error={errors.carryOverMax}
            onChange={(event) => {
              setCarry(event.target.value);
            }}
          />
          <Choice
            id="aturan-cuti-berakhir"
            label="Sisa cuti berlaku sampai akhir"
            value={expires}
            options={Array.from({ length: 12 }, (_, index) => ({
              value: String(index + 1),
              label: monthLabel(index + 1),
            }))}
            error={errors.carryOverExpiresMonth}
            onChange={setExpires}
          />
        </div>
        <Toggle
          id="aturan-cuti-prorata"
          label="Tahun pertama dihitung sebanding sisa bulan"
          checked={prorate}
          onChange={setProrate}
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

export function HolidayDialog({ holiday }: { holiday?: Holiday }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(holiday ? "Hari libur disimpan." : "Hari libur ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveHolidayAction, { onSuccess: done });
  const prefix = `libur-${holiday?.date ?? "baru"}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDate(holiday?.date ?? "");
          setName(holiday?.name ?? "");
          setKind(holiday?.kind ?? "libur_nasional");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={holiday ? `Ubah ${holiday.name}` : "Hari libur"}
      description="Hari libur tidak dihitung sebagai hari cuti dan tidak dianggap belum absen."
      icon={holiday ? PencilEdit01Icon : Calendar03Icon}
      busy={isExecuting}
      trigger={
        holiday ? (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah hari libur
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={holiday ? `Ubah hari libur ${holiday.name}` : "Tambah hari libur"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = holidaySchema.safeParse({ date, name, kind });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TextField
          label="Tanggal"
          type="date"
          value={date}
          disabled={Boolean(holiday)}
          error={errors.date}
          onChange={(event) => {
            setDate(event.target.value);
          }}
        />
        <TextField
          label="Nama hari libur"
          value={name}
          maxLength={100}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Choice
          id={`${prefix}-jenis`}
          label="Jenis"
          value={kind}
          options={HOLIDAY_KINDS.map((value) => ({ value, label: HOLIDAY_KIND_LABEL[value] }))}
          error={errors.kind}
          onChange={setKind}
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

export function RemoveHolidayDialog({ holiday }: { holiday: Holiday }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Hari libur dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removeHolidayAction, {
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
      title={`Hapus ${holiday.name}?`}
      description={`${formatDateWIB(holiday.date)} kembali menjadi hari kerja biasa.`}
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ date: holiday.date });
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

export function AdjustBalanceDialog({ employee }: { employee: LeaveEmployee }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("tambah");
  const [days, setDays] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Saldo cuti diubah.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(adjustLeaveBalanceAction, {
    onSuccess: done,
  });
  const prefix = `saldo-${employee.userId}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setMode("tambah");
          setDays("");
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Ubah saldo ${employee.fullName}`}
      description="Perubahan tercatat bersama alasannya."
      icon={PencilEdit01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={PencilEdit01Icon} size={16} />
          Ubah saldo
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Ubah saldo cuti ${employee.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const amount = toNumber(days);
          const check = leaveAdjustSchema.safeParse({
            userId: employee.userId,
            days: mode === "kurangi" ? -amount : amount,
            note,
          });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <Choice
          id={`${prefix}-arah`}
          label="Perubahan"
          value={mode}
          options={[
            { value: "tambah", label: "Tambah saldo" },
            { value: "kurangi", label: "Kurangi saldo" },
          ]}
          onChange={setMode}
        />
        <TextField
          label="Jumlah hari"
          inputMode="decimal"
          value={days}
          error={errors.days}
          onChange={(event) => {
            setDays(event.target.value);
          }}
        />
        <TextField
          label="Alasan"
          value={note}
          maxLength={300}
          error={errors.note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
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
