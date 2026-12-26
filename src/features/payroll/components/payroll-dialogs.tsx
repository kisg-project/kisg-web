"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Settings02Icon,
  StopIcon,
  TaxesIcon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import {
  BPJS_PROGRAMS,
  BPJS_PROGRAM_LABEL,
  PAYROLL_CALCS,
  PAYROLL_CALC_LABEL,
  PAYROLL_COMPONENT_KINDS,
  PAYROLL_COMPONENT_KIND_LABEL,
  PAYROLL_LATE_MODES,
  PAYROLL_LATE_MODE_LABEL,
  PPH21_SCHEME_LABEL,
  PTKP_STATUSES,
  TER_CATEGORIES,
  type BpjsProgram,
  type PayrollCalc,
  type Pph21Scheme,
} from "@/config/payroll";
import { formatDateWIB } from "@/lib/format";
import {
  endEmployeeComponentAction,
  removeBpjsRateAction,
  removePayrollComponentAction,
  removePph21BracketAction,
  saveBpjsRateAction,
  saveEmployeePayrollSettingsAction,
  savePayrollComponentAction,
  savePayrollSettingsAction,
  savePph21BracketAction,
  savePph21SettingsAction,
  savePtkpAction,
  setEmployeeComponentAction,
} from "../actions";
import {
  bpjsRateSchema,
  employeeComponentSchema,
  employeePayrollSettingsSchema,
  endEmployeeComponentSchema,
  payrollComponentSchema,
  payrollSettingsSchema,
  pph21BracketSchema,
  pph21SettingsSchema,
  ptkpSchema,
} from "../schemas";
import type {
  BpjsRate,
  EmployeeComponent,
  PayrollComponent,
  PayrollEmployee,
  PayrollSettings,
  Pph21Bracket,
  Ptkp,
} from "../types";
import { dayOptions, payrollPeriod, percentLabel } from "../utils";
import {
  AmountField,
  PercentField,
  Toggle,
  numberOrNaN,
  numberOrNull,
  useDone,
} from "./payroll-fields";

type Errors = Record<string, string>;

function settingsForm(settings: PayrollSettings) {
  return {
    periodStartDay: String(settings.periodStartDay),
    payDay: String(settings.payDay),
    payNextMonth: settings.payNextMonth ? "berikutnya" : "sama",
    deductLate: settings.deductLate,
    lateMode: settings.lateMode as string,
    lateAmount: settings.lateAmount,
    deductEarlyLeave: settings.deductEarlyLeave,
    halfDayMinutes: settings.halfDayMinutes,
    deductAbsent: settings.deductAbsent,
    forgotClockOutPresent: settings.forgotClockOutPresent,
    maxDeductionPercent: settings.maxDeductionPercent,
    lateReminderCount: settings.lateReminderCount,
    bpjsEnabled: settings.bpjsEnabled,
    pph21Enabled: settings.pph21Enabled,
  };
}

export function PayrollSettingsDialog({
  settings,
  today,
}: {
  settings: PayrollSettings;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => settingsForm(settings));
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Aturan gaji disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(savePayrollSettingsAction, {
    onSuccess: done,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const preview = payrollPeriod(
    {
      periodStartDay: Number(form.periodStartDay),
      payDay: Number(form.payDay),
      payNextMonth: form.payNextMonth === "berikutnya",
    },
    year,
    month,
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(settingsForm(settings));
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Aturan gaji"
      description="Berlaku untuk periode gaji yang belum dikunci."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={16} />
          Ubah aturan gaji
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan gaji"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = payrollSettingsSchema.safeParse({
            ...form,
            periodStartDay: Number(form.periodStartDay),
            payDay: Number(form.payDay),
            payNextMonth: form.payNextMonth === "berikutnya",
            lateAmount: form.lateAmount,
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
          <Choice
            id="gaji-mulai-periode"
            label="Periode mulai tanggal"
            value={form.periodStartDay}
            options={dayOptions()}
            error={errors.periodStartDay}
            onChange={(value) => {
              set("periodStartDay", value);
            }}
          />
          <Choice
            id="gaji-tanggal-gajian"
            label="Tanggal gajian"
            value={form.payDay}
            options={dayOptions()}
            error={errors.payDay}
            onChange={(value) => {
              set("payDay", value);
            }}
          />
          <Choice
            id="gaji-bulan-gajian"
            label="Gajian di bulan"
            value={form.payNextMonth}
            options={[
              { value: "berikutnya", label: "Bulan berikutnya" },
              { value: "sama", label: "Bulan yang sama" },
            ]}
            onChange={(value) => {
              set("payNextMonth", value);
            }}
          />
        </div>
        <p role="status" className="rounded-lg bg-(--band-soft) px-3 py-2 text-[0.8125rem]">
          {`Periode ${formatDateWIB(preview.start)} sampai ${formatDateWIB(preview.end)}, gajian ${formatDateWIB(preview.payOn)}.`}
        </p>
        <Toggle
          id="gaji-potong-terlambat"
          label="Potong gaji saat terlambat"
          checked={form.deductLate}
          onChange={(value) => {
            set("deductLate", value);
          }}
        />
        {form.deductLate ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice
              id="gaji-cara-terlambat"
              label="Cara potong terlambat"
              value={form.lateMode}
              options={PAYROLL_LATE_MODES.map((value) => ({
                value,
                label: PAYROLL_LATE_MODE_LABEL[value],
              }))}
              error={errors.lateMode}
              onChange={(value) => {
                set("lateMode", value);
              }}
            />
            {form.lateMode === "per_kejadian" ? (
              <AmountField
                id="gaji-potongan-kejadian"
                label="Potongan per kejadian"
                value={form.lateAmount}
                error={errors.lateAmount}
                onChange={(value) => {
                  set("lateAmount", value);
                }}
              />
            ) : null}
          </div>
        ) : null}
        <Toggle
          id="gaji-potong-pulang-cepat"
          label="Potong gaji saat pulang cepat"
          checked={form.deductEarlyLeave}
          onChange={(value) => {
            set("deductEarlyLeave", value);
          }}
        />
        <Toggle
          id="gaji-potong-mangkir"
          label="Potong upah sehari saat tidak hadir tanpa izin"
          checked={form.deductAbsent}
          onChange={(value) => {
            set("deductAbsent", value);
          }}
        />
        <Toggle
          id="gaji-lupa-pulang"
          label="Lupa absen pulang tetap dihitung hadir"
          checked={form.forgotClockOutPresent}
          onChange={(value) => {
            set("forgotClockOutPresent", value);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <AmountField
            id="gaji-setengah-hari"
            label="Dihitung setengah hari setelah"
            prefix={undefined}
            suffix="menit"
            value={form.halfDayMinutes}
            error={errors.halfDayMinutes}
            onChange={(value) => {
              set("halfDayMinutes", value);
            }}
          />
          <AmountField
            id="gaji-batas-potongan"
            label="Batas potongan dari upah sebulan"
            prefix={undefined}
            suffix="%"
            value={form.maxDeductionPercent}
            error={errors.maxDeductionPercent}
            onChange={(value) => {
              set("maxDeductionPercent", value);
            }}
          />
          <AmountField
            id="gaji-teguran"
            label="Teguran setelah terlambat"
            prefix={undefined}
            suffix="kali"
            hint="0 berarti tanpa teguran."
            value={form.lateReminderCount}
            error={errors.lateReminderCount}
            onChange={(value) => {
              set("lateReminderCount", value);
            }}
          />
        </div>
        <Toggle
          id="gaji-hitung-bpjs"
          label="Hitung iuran BPJS"
          checked={form.bpjsEnabled}
          onChange={(value) => {
            set("bpjsEnabled", value);
          }}
        />
        <Toggle
          id="gaji-hitung-pph21"
          label="Hitung PPh 21"
          checked={form.pph21Enabled}
          onChange={(value) => {
            set("pph21Enabled", value);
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

export function Pph21SettingsDialog({ settings }: { settings: PayrollSettings }) {
  const initial = () => ({
    jobCostPercent: settings.jobCostPercent,
    jobCostAnnualMax: settings.jobCostAnnualMax,
    dailyFreeMax: settings.dailyFreeMax,
    dailyRate: settings.dailyRate,
    dailyMax: settings.dailyMax,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Aturan PPh 21 disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(savePph21SettingsAction, {
    onSuccess: done,
  });
  const set = (key: keyof typeof form, value: number) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(initial());
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Aturan PPh 21"
      description="Dipakai untuk masa Desember dan pegawai harian."
      icon={TaxesIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={TaxesIcon} size={16} />
          Ubah aturan PPh 21
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Aturan PPh 21"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = pph21SettingsSchema.safeParse(form);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <PercentField
            id="pph-biaya-jabatan"
            label="Biaya jabatan"
            value={form.jobCostPercent}
            error={errors.jobCostPercent}
            onChange={(value) => {
              set("jobCostPercent", value);
            }}
          />
          <AmountField
            id="pph-batas-jabatan"
            label="Batas biaya jabatan setahun"
            value={form.jobCostAnnualMax}
            error={errors.jobCostAnnualMax}
            onChange={(value) => {
              set("jobCostAnnualMax", value);
            }}
          />
          <AmountField
            id="pph-bebas-harian"
            label="Harian bebas pajak sampai"
            value={form.dailyFreeMax}
            error={errors.dailyFreeMax}
            onChange={(value) => {
              set("dailyFreeMax", value);
            }}
          />
          <PercentField
            id="pph-tarif-harian"
            label="Tarif efektif harian"
            value={form.dailyRate}
            error={errors.dailyRate}
            onChange={(value) => {
              set("dailyRate", value);
            }}
          />
          <AmountField
            id="pph-batas-harian"
            label="Tarif harian berlaku sampai"
            value={form.dailyMax}
            error={errors.dailyMax}
            onChange={(value) => {
              set("dailyMax", value);
            }}
          />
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

function componentForm(component?: PayrollComponent) {
  return {
    name: component?.name ?? "",
    kind: (component?.kind ?? "tambahan") as string,
    calc: (component?.calc ?? "tetap") as string,
    defaultAmount: component ? component.defaultAmount : Number.NaN,
    defaultPercent: numberOrNaN(component?.defaultPercent),
    taxable: component?.taxable ?? true,
    bpjsBase: component?.bpjsBase ?? false,
    overtimeBase: component?.overtimeBase ?? false,
  };
}

export function ComponentDialog({ component }: { component?: PayrollComponent }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => componentForm(component));
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone(component ? "Komponen gaji diubah." : "Komponen gaji ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(savePayrollComponentAction, {
    onSuccess: done,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const fixedAddition = form.kind === "tambahan" && form.calc === "tetap";
  const prefix = component ? `komponen-${component.id}` : "komponen-baru";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(componentForm(component));
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={component ? `Ubah ${component.name}` : "Tambah komponen gaji"}
      description="Nominal bawaan dipakai saat komponen diberikan ke karyawan."
      icon={component ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        component ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah komponen
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={component ? `Ubah komponen ${component.name}` : "Tambah komponen gaji"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const percent = form.calc === "persen_upah";
          const check = payrollComponentSchema.safeParse({
            id: component?.id ?? null,
            name: form.name,
            kind: form.kind,
            calc: form.calc,
            defaultAmount: percent ? null : numberOrNull(form.defaultAmount),
            defaultPercent: percent ? numberOrNull(form.defaultPercent) : null,
            taxable: form.taxable,
            bpjsBase: fixedAddition && form.bpjsBase,
            overtimeBase: fixedAddition && form.overtimeBase,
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
          label="Nama komponen"
          value={form.name}
          error={errors.name}
          onChange={(event) => {
            set("name", event.target.value);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`${prefix}-jenis`}
            label="Jenis"
            value={form.kind}
            options={PAYROLL_COMPONENT_KINDS.map((value) => ({
              value,
              label: PAYROLL_COMPONENT_KIND_LABEL[value],
            }))}
            error={errors.kind}
            onChange={(value) => {
              set("kind", value);
            }}
          />
          <Choice
            id={`${prefix}-hitung`}
            label="Cara hitung"
            value={form.calc}
            options={PAYROLL_CALCS.map((value) => ({ value, label: PAYROLL_CALC_LABEL[value] }))}
            error={errors.calc}
            onChange={(value) => {
              set("calc", value);
            }}
          />
          {form.calc === "persen_upah" ? (
            <PercentField
              id={`${prefix}-persen`}
              label="Persen bawaan dari upah"
              value={form.defaultPercent}
              error={errors.defaultPercent}
              onChange={(value) => {
                set("defaultPercent", value);
              }}
            />
          ) : (
            <AmountField
              id={`${prefix}-nominal`}
              label={
                form.calc === "per_hadir"
                  ? "Nominal bawaan per hari hadir"
                  : "Nominal bawaan per bulan"
              }
              value={form.defaultAmount}
              error={errors.defaultAmount}
              onChange={(value) => {
                set("defaultAmount", value);
              }}
            />
          )}
        </div>
        <Toggle
          id={`${prefix}-pajak`}
          label={form.kind === "tambahan" ? "Kena PPh 21" : "Mengurangi penghasilan kena pajak"}
          checked={form.taxable}
          onChange={(value) => {
            set("taxable", value);
          }}
        />
        {fixedAddition ? (
          <>
            <Toggle
              id={`${prefix}-bpjs`}
              label="Ikut dasar iuran BPJS"
              checked={form.bpjsBase}
              onChange={(value) => {
                set("bpjsBase", value);
              }}
            />
            <Toggle
              id={`${prefix}-lembur`}
              label="Ikut dasar upah lembur"
              checked={form.overtimeBase}
              onChange={(value) => {
                set("overtimeBase", value);
              }}
            />
          </>
        ) : null}
        {errors.bpjsBase ? <p className="text-xs text-destructive">{errors.bpjsBase}</p> : null}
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

export function RemoveComponentDialog({
  component,
  usedBy,
}: {
  component: PayrollComponent;
  usedBy: number;
}) {
  const [open, setOpen] = useState(false);
  const done = useDone("Komponen gaji dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removePayrollComponentAction, {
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
      title={`Hapus ${component.name}?`}
      description={
        usedBy > 0
          ? `Komponen berhenti untuk ${String(usedBy)} karyawan mulai hari ini. Slip yang sudah terbit tidak berubah.`
          : "Komponen tidak bisa dipilih lagi. Slip yang sudah terbit tidak berubah."
      }
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: component.id });
      }}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}

function defaultValue(component: PayrollComponent | undefined) {
  return {
    amount: component && component.calc !== "persen_upah" ? component.defaultAmount : Number.NaN,
    percent: numberOrNaN(component?.defaultPercent),
  };
}

export function EmployeeComponentDialog({
  employee,
  components,
  today,
  item,
}: {
  employee: PayrollEmployee;
  components: PayrollComponent[];
  today: string;
  item?: EmployeeComponent;
}) {
  const choices = components.filter((component) => component.systemKey === null);
  const [open, setOpen] = useState(false);
  const [componentId, setComponentId] = useState("");
  const [amount, setAmount] = useState(Number.NaN);
  const [percent, setPercent] = useState(Number.NaN);
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone(item ? "Nilai komponen diubah." : "Komponen diberikan ke karyawan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(setEmployeeComponentAction, {
    onSuccess: done,
  });
  const selected = choices.find((component) => component.id === componentId);
  const calc: PayrollCalc | undefined = item?.calc ?? selected?.calc;
  const prefix = item ? `komponen-karyawan-${item.id}` : `komponen-karyawan-${employee.userId}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setComponentId(item?.componentId ?? "");
          setAmount(numberOrNaN(item?.amount));
          setPercent(numberOrNaN(item?.percent));
          setEffectiveFrom(item && item.effectiveFrom > today ? item.effectiveFrom : today);
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={item ? `Ubah ${item.name}` : "Tambah komponen"}
      description={
        item
          ? `Nilai baru untuk ${employee.fullName}. Nilai lama berakhir sehari sebelumnya.`
          : `Komponen gaji untuk ${employee.fullName}.`
      }
      icon={item ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        item ? (
          <Button type="button" size="sm" variant="outline" aria-label={`Ubah ${item.name}`}>
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={choices.length === 0}>
            <Icon icon={PlusSignIcon} size={16} />
            Tambah komponen
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={
          item ? `Ubah ${item.name} ${employee.fullName}` : `Tambah komponen ${employee.fullName}`
        }
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const issues: Errors = {};
          if (!calc) issues.componentId = "Pilih komponen gaji.";
          const check = employeeComponentSchema.safeParse({
            userId: employee.userId,
            componentId,
            calc: calc ?? "tetap",
            amount: calc === "persen_upah" ? null : numberOrNull(amount),
            percent: calc === "persen_upah" ? numberOrNull(percent) : null,
            effectiveFrom,
            note,
          });
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors({ ...(check.success ? {} : issuesByField(check.error.issues)), ...issues });
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        {item ? null : (
          <Choice
            id={`${prefix}-komponen`}
            label="Komponen"
            value={componentId}
            options={choices.map((component) => ({
              value: component.id,
              label: `${component.name}, ${PAYROLL_COMPONENT_KIND_LABEL[component.kind].toLowerCase()}`,
            }))}
            error={errors.componentId}
            onChange={(value) => {
              setComponentId(value);
              const next = defaultValue(choices.find((component) => component.id === value));
              setAmount(next.amount);
              setPercent(next.percent);
            }}
          />
        )}
        {calc === "persen_upah" ? (
          <PercentField
            id={`${prefix}-persen`}
            label="Persen dari upah"
            value={percent}
            error={errors.percent}
            onChange={setPercent}
          />
        ) : calc ? (
          <AmountField
            id={`${prefix}-nominal`}
            label={calc === "per_hadir" ? "Nominal per hari hadir" : "Nominal per bulan"}
            value={amount}
            error={errors.amount}
            onChange={setAmount}
          />
        ) : null}
        <TextField
          label="Berlaku mulai"
          type="date"
          value={effectiveFrom}
          error={errors.effectiveFrom}
          onChange={(event) => {
            setEffectiveFrom(event.target.value);
          }}
        />
        <NoteField
          id={`${prefix}-catatan`}
          label="Catatan (opsional)"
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

export function EndEmployeeComponentDialog({
  item,
  employeeName,
  today,
}: {
  item: EmployeeComponent;
  employeeName: string;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [effectiveTo, setEffectiveTo] = useState(today);
  const [error, setError] = useState<string>();
  const done = useDone(`${item.name} diakhiri.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(endEmployeeComponentAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setEffectiveTo(item.effectiveFrom > today ? item.effectiveFrom : today);
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={`Akhiri ${item.name}`}
      description={`Komponen tidak dihitung lagi untuk ${employeeName} setelah tanggal ini.`}
      icon={StopIcon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="danger-outline" aria-label={`Akhiri ${item.name}`}>
          <Icon icon={StopIcon} size={16} />
          Akhiri
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Akhiri ${item.name} ${employeeName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = endEmployeeComponentSchema.safeParse({ id: item.id, effectiveTo });
          if (!check.success) {
            setError(check.error.issues[0]?.message);
            return;
          }
          setError(undefined);
          execute(check.data);
        }}
      >
        <TextField
          label="Berlaku sampai"
          type="date"
          value={effectiveTo}
          error={error}
          onChange={(event) => {
            setEffectiveTo(event.target.value);
          }}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone="danger"
          saveLabel="Akhiri"
          busyLabel="Menyimpan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function EmployeeTaxDialog({ employee }: { employee: PayrollEmployee }) {
  const initial = () => ({
    ...employee.settings,
    ptkpStatus: employee.settings.ptkpStatus as string,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Pajak dan BPJS karyawan disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveEmployeePayrollSettingsAction, {
    onSuccess: done,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const prefix = `pajak-${employee.userId}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(initial());
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Pajak dan BPJS"
      description={employee.fullName}
      icon={TaxesIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={TaxesIcon} size={16} />
          Pajak dan BPJS
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Pajak dan BPJS ${employee.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = employeePayrollSettingsSchema.safeParse({
            userId: employee.userId,
            ptkpStatus: form.ptkpStatus,
            pph21: form.pph21,
            bpjsKesehatan: form.bpjsKesehatan,
            bpjsJht: form.bpjsJht,
            bpjsJp: form.bpjsJp,
            bpjsJkkJkm: form.bpjsJkkJkm,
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
          id={`${prefix}-ptkp`}
          label="Status PTKP"
          value={form.ptkpStatus}
          options={PTKP_STATUSES.map((value) => ({ value, label: value }))}
          error={errors.ptkpStatus}
          onChange={(value) => {
            set("ptkpStatus", value);
          }}
        />
        <Toggle
          id={`${prefix}-pph21`}
          label="Potong PPh 21"
          checked={form.pph21}
          onChange={(value) => {
            set("pph21", value);
          }}
        />
        <Toggle
          id={`${prefix}-kesehatan`}
          label="Ikut BPJS Kesehatan"
          checked={form.bpjsKesehatan}
          onChange={(value) => {
            set("bpjsKesehatan", value);
          }}
        />
        <Toggle
          id={`${prefix}-jht`}
          label="Ikut Jaminan Hari Tua"
          checked={form.bpjsJht}
          onChange={(value) => {
            set("bpjsJht", value);
          }}
        />
        <Toggle
          id={`${prefix}-jp`}
          label="Ikut Jaminan Pensiun"
          checked={form.bpjsJp}
          onChange={(value) => {
            set("bpjsJp", value);
          }}
        />
        <Toggle
          id={`${prefix}-jkk`}
          label="Ikut Jaminan Kecelakaan Kerja dan Kematian"
          checked={form.bpjsJkkJkm}
          onChange={(value) => {
            set("bpjsJkkJkm", value);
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

export function BpjsRateDialog({
  today,
  current,
}: {
  today: string;
  current: Map<BpjsProgram, BpjsRate>;
}) {
  const fill = (program: BpjsProgram) => {
    const rate = current.get(program);
    return {
      program: program as string,
      employerPercent: numberOrNaN(rate?.employerPercent),
      employeePercent: numberOrNaN(rate?.employeePercent),
      wageCap: numberOrNaN(rate?.wageCap),
      effectiveFrom: today,
      note: "",
    };
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => fill("kesehatan"));
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Tarif BPJS disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveBpjsRateAction, {
    onSuccess: done,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((currentForm) => ({ ...currentForm, [key]: value }));
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(fill("kesehatan"));
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Tarif BPJS baru"
      description="Tarif lama tetap dipakai untuk periode sebelum tanggal berlaku."
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={PlusSignIcon} size={16} />
          Tarif baru
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Tarif BPJS baru"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = bpjsRateSchema.safeParse({
            program: form.program,
            employerPercent: form.employerPercent,
            employeePercent: form.employeePercent,
            wageCap: numberOrNull(form.wageCap),
            effectiveFrom: form.effectiveFrom,
            note: form.note,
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
          id="bpjs-program"
          label="Program"
          value={form.program}
          options={BPJS_PROGRAMS.map((value) => ({ value, label: BPJS_PROGRAM_LABEL[value] }))}
          error={errors.program}
          onChange={(value) => {
            const next = fill(value as BpjsProgram);
            setForm((currentForm) => ({
              ...next,
              effectiveFrom: currentForm.effectiveFrom,
              note: currentForm.note,
            }));
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <PercentField
            id="bpjs-perusahaan"
            label="Iuran perusahaan"
            value={form.employerPercent}
            error={errors.employerPercent}
            onChange={(value) => {
              set("employerPercent", value);
            }}
          />
          <PercentField
            id="bpjs-karyawan"
            label="Iuran karyawan"
            value={form.employeePercent}
            error={errors.employeePercent}
            onChange={(value) => {
              set("employeePercent", value);
            }}
          />
          <AmountField
            id="bpjs-batas"
            label="Batas upah (opsional)"
            hint="Kosongkan kalau tanpa batas."
            value={form.wageCap}
            error={errors.wageCap}
            onChange={(value) => {
              set("wageCap", value);
            }}
          />
          <TextField
            label="Berlaku mulai"
            type="date"
            value={form.effectiveFrom}
            error={errors.effectiveFrom}
            onChange={(event) => {
              set("effectiveFrom", event.target.value);
            }}
          />
        </div>
        <TextField
          label="Dasar aturan (opsional)"
          value={form.note}
          error={errors.note}
          onChange={(event) => {
            set("note", event.target.value);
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

export function RemoveBpjsRateDialog({ rate }: { rate: BpjsRate }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Tarif BPJS dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removeBpjsRateAction, {
    onSuccess: done,
  });
  const label = `${BPJS_PROGRAM_LABEL[rate.program]} ${formatDateWIB(rate.effectiveFrom)}`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      title={`Hapus tarif ${label}?`}
      description="Periode setelah tanggal itu memakai tarif sebelumnya."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: rate.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="ghost" aria-label={`Hapus tarif ${label}`}>
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      }
    />
  );
}

export function PtkpDialog({ ptkp }: { ptkp: Ptkp }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(ptkp.annualAmount);
  const [category, setCategory] = useState<string>(ptkp.category);
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone(`PTKP ${ptkp.status} disimpan.`, () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(savePtkpAction, { onSuccess: done });
  const id = `ptkp-${ptkp.status.replace("/", "-")}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAmount(ptkp.annualAmount);
          setCategory(ptkp.category);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`PTKP ${ptkp.status}`}
      description="Penghasilan tidak kena pajak setahun dan kategori TER."
      icon={PencilEdit01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="ghost" aria-label={`Ubah PTKP ${ptkp.status}`}>
          <Icon icon={PencilEdit01Icon} size={16} />
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`PTKP ${ptkp.status}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = ptkpSchema.safeParse({
            status: ptkp.status,
            annualAmount: amount,
            category,
          });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <AmountField
          id={`${id}-nominal`}
          label="PTKP setahun"
          value={amount}
          error={errors.annualAmount}
          onChange={setAmount}
        />
        <Choice
          id={`${id}-kategori`}
          label="Kategori TER"
          value={category}
          options={TER_CATEGORIES.map((value) => ({ value, label: `Kategori ${value}` }))}
          error={errors.category}
          onChange={setCategory}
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

export function BracketDialog({
  scheme,
  bracket,
}: {
  scheme: Pph21Scheme;
  bracket?: Pph21Bracket;
}) {
  const [open, setOpen] = useState(false);
  const [lowerBound, setLowerBound] = useState(Number.NaN);
  const [upperBound, setUpperBound] = useState(Number.NaN);
  const [rate, setRate] = useState(Number.NaN);
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone(bracket ? "Lapisan tarif diubah." : "Lapisan tarif ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(savePph21BracketAction, {
    onSuccess: done,
  });
  const id = bracket ? `lapisan-${bracket.id}` : `lapisan-baru-${scheme}`;
  const label = bracket ? `lapisan mulai ${String(bracket.lowerBound)}` : "lapisan";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setLowerBound(bracket ? bracket.lowerBound : Number.NaN);
          setUpperBound(numberOrNaN(bracket?.upperBound));
          setRate(bracket ? bracket.rate : Number.NaN);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={bracket ? "Ubah lapisan tarif" : "Tambah lapisan tarif"}
      description={PPH21_SCHEME_LABEL[scheme]}
      icon={bracket ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        bracket ? (
          <Button type="button" size="sm" variant="ghost" aria-label={`Ubah ${label}`}>
            <Icon icon={PencilEdit01Icon} size={16} />
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah lapisan
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={bracket ? "Ubah lapisan tarif" : "Tambah lapisan tarif"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = pph21BracketSchema.safeParse({
            id: bracket?.id ?? null,
            scheme,
            lowerBound,
            upperBound: numberOrNull(upperBound),
            rate,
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
          <AmountField
            id={`${id}-bawah`}
            label="Penghasilan dari"
            value={lowerBound}
            error={errors.lowerBound}
            onChange={setLowerBound}
          />
          <AmountField
            id={`${id}-atas`}
            label="Sampai (opsional)"
            hint="Kosongkan untuk lapisan tertinggi."
            value={upperBound}
            error={errors.upperBound}
            onChange={setUpperBound}
          />
          <PercentField
            id={`${id}-tarif`}
            label="Tarif"
            value={rate}
            error={errors.rate}
            onChange={setRate}
          />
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

export function RemoveBracketDialog({ bracket }: { bracket: Pph21Bracket }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Lapisan tarif dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removePph21BracketAction, {
    onSuccess: done,
  });
  const label = `lapisan mulai ${String(bracket.lowerBound)}`;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      title={`Hapus lapisan ${percentLabel(bracket.rate)}?`}
      description="Tabel perlu disambung lagi supaya tidak ada celah."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: bracket.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="ghost" aria-label={`Hapus ${label}`}>
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      }
    />
  );
}
