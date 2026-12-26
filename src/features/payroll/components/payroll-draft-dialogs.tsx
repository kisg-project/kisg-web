"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Calculator01Icon,
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  RefreshIcon,
  UndoIcon,
} from "@hugeicons/core-free-icons";
import { DetailRows } from "@/components/shared/detail-card";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import {
  addPayrollLineAction,
  calculatePayrollDraftAction,
  deletePayrollDraftAction,
  editPayrollLineAction,
  removePayrollLineAction,
  resetPayrollLineAction,
} from "../actions";
import { addPayrollLineSchema, editPayrollLineSchema } from "../schemas";
import type { PayrollLine, PayrollPeriod, PayrollPeriodOption, PayrollSlip } from "../types";
import { AmountField, Toggle, numberOrNull, useDone } from "./payroll-fields";

type Errors = Record<string, string>;

const keyOf = (option: { year: number; month: number }) =>
  `${String(option.year)}-${String(option.month).padStart(2, "0")}`;

export function CreateDraftDialog({ options }: { options: PayrollPeriodOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const { execute, isExecuting, result, reset } = useAction(calculatePayrollDraftAction, {
    onSuccess: ({ data }) => {
      setOpen(false);
      toast.success("Draf gaji dibuat.");
      router.push(`${pathname}?periode=${data.key}`);
      router.refresh();
    },
  });
  const chosen = options.find((option) => keyOf(option) === value);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setValue(options[0] ? keyOf(options[0]) : "");
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Buat draf gaji"
      description="Dihitung dari kontrak, absensi, cuti, dan lembur."
      icon={Calculator01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" disabled={options.length === 0}>
          <Icon icon={PlusSignIcon} size={16} />
          Buat draf gaji
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Buat draf gaji"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!chosen) {
            setError("Pilih bulan gaji.");
            return;
          }
          setError(undefined);
          execute({ year: chosen.year, month: chosen.month });
        }}
      >
        <Choice
          id="draf-gaji-bulan"
          label="Bulan gaji"
          value={value}
          options={options.map((option) => ({ value: keyOf(option), label: option.title }))}
          error={error}
          onChange={setValue}
        />
        {chosen ? (
          <div role="status" className="rounded-lg border border-(--line-soft) px-3 py-2">
            <DetailRows
              rows={[
                [
                  "Periode",
                  `${formatDateWIB(chosen.startsOn)} sampai ${formatDateWIB(chosen.endsOn)}`,
                ],
                ["Gajian", formatDateWIB(chosen.payOn)],
              ]}
            />
          </div>
        ) : null}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          saveLabel="Hitung gaji"
          busyLabel="Menghitung"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function RecalculateDraftDialog({ period }: { period: PayrollPeriod }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Draf gaji dihitung ulang.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(calculatePayrollDraftAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={RefreshIcon}
      tone="primary"
      title={`Hitung ulang gaji ${period.title}?`}
      description="Absensi, cuti, dan lembur terbaru dipakai. Baris yang diubah manual tetap."
      confirmLabel="Hitung ulang"
      busyLabel="Menghitung"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ year: period.year, month: period.month });
      }}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={RefreshIcon} size={16} />
          Hitung ulang
        </Button>
      }
    />
  );
}

export function DeleteDraftDialog({ period }: { period: PayrollPeriod }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(deletePayrollDraftAction, {
    onSuccess: () => {
      setOpen(false);
      toast.success("Draf gaji dihapus.");
      router.push(pathname);
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      title={`Hapus draf gaji ${period.title}?`}
      description="Semua rincian gaji periode ini ikut terhapus."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: period.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus draf
        </Button>
      }
    />
  );
}

export function EditLineDialog({ slip, line }: { slip: PayrollSlip; line: PayrollLine }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(line.amount);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Baris gaji diubah.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(editPayrollLineAction, {
    onSuccess: done,
  });
  const prefix = `ubah-baris-${slip.id}-${line.code}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAmount(line.amount);
          setNote(line.note ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Ubah ${line.label}`}
      description={
        line.autoAmount === null
          ? `${slip.fullName}. Baris tambahan manual.`
          : `${slip.fullName}. Hitungan sistem ${formatRupiah(line.autoAmount)}.`
      }
      icon={PencilEdit01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="icon" variant="ghost" aria-label={`Ubah ${line.label}`}>
          <Icon icon={PencilEdit01Icon} size={16} />
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Ubah ${line.label} ${slip.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = editPayrollLineSchema.safeParse({
            slipId: slip.id,
            code: line.code,
            amount: numberOrNull(amount),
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
        <AmountField
          id={`${prefix}-nominal`}
          label="Nominal"
          value={amount}
          error={errors.amount}
          onChange={setAmount}
        />
        <NoteField
          id={`${prefix}-alasan`}
          label="Alasan perubahan"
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

export function ResetLineDialog({ slip, line }: { slip: PayrollSlip; line: PayrollLine }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Baris gaji dikembalikan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(resetPayrollLineAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={UndoIcon}
      tone="primary"
      title={`Kembalikan ${line.label}?`}
      description={`Nominal kembali ke hitungan sistem ${formatRupiah(line.autoAmount ?? 0)}.`}
      confirmLabel="Kembalikan"
      busyLabel="Menyimpan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ slipId: slip.id, code: line.code });
      }}
      trigger={
        <Button type="button" size="icon" variant="ghost" aria-label={`Kembalikan ${line.label}`}>
          <Icon icon={UndoIcon} size={16} />
        </Button>
      }
    />
  );
}

export function RemoveLineDialog({ slip, line }: { slip: PayrollSlip; line: PayrollLine }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Baris gaji dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removePayrollLineAction, {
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
      title={`Hapus ${line.label}?`}
      description="Baris tambahan ini dihapus dari rincian gaji."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ slipId: slip.id, code: line.code });
      }}
      trigger={
        <Button type="button" size="icon" variant="ghost" aria-label={`Hapus ${line.label}`}>
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      }
    />
  );
}

export function AddLineDialog({ slip }: { slip: PayrollSlip }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [kind, setKind] = useState("pendapatan");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState(Number.NaN);
  const [taxable, setTaxable] = useState(true);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Baris gaji ditambahkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(addPayrollLineAction, {
    onSuccess: done,
  });
  const prefix = `tambah-baris-${slip.id}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setId(crypto.randomUUID());
          setKind("pendapatan");
          setLabel("");
          setAmount(Number.NaN);
          setTaxable(true);
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Tambah baris gaji"
      description={`Baris manual untuk ${slip.fullName}.`}
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={PlusSignIcon} size={16} />
          Tambah baris
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Tambah baris gaji ${slip.fullName}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = addPayrollLineSchema.safeParse({
            slipId: slip.id,
            id,
            kind,
            label,
            amount: numberOrNull(amount),
            taxable,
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
          id={`${prefix}-jenis`}
          label="Jenis"
          value={kind}
          options={[
            { value: "pendapatan", label: "Pendapatan" },
            { value: "potongan", label: "Potongan" },
          ]}
          error={errors.kind}
          onChange={setKind}
        />
        <TextField
          label="Nama baris"
          value={label}
          error={errors.label}
          onChange={(event) => {
            setLabel(event.target.value);
          }}
        />
        <AmountField
          id={`${prefix}-nominal`}
          label="Nominal"
          value={amount}
          error={errors.amount}
          onChange={setAmount}
        />
        <Toggle
          id={`${prefix}-pajak`}
          label={kind === "potongan" ? "Mengurangi penghasilan kena pajak" : "Kena pajak"}
          checked={taxable}
          onChange={setTaxable}
        />
        <NoteField
          id={`${prefix}-alasan`}
          label="Alasan"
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
