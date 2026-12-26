"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  MoneyBag02Icon,
  PlusSignIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EMPLOYEE_LOAN_STATUS_LABEL } from "@/config/payroll";
import { formatDateTimeWIB, formatMonth, formatRupiah } from "@/lib/format";
import { closeLoanAction, requestLoanAction } from "../actions";
import { closeLoanSchema, requestLoanSchema } from "../schemas";
import type { PayrollLoan, PayrollLoans, PayrollSetup } from "../types";
import { AmountField, numberOrNull, useDone } from "./payroll-fields";

type Errors = Record<string, string>;

function RequestLoanDialog({ setup, loans }: { setup: PayrollSetup; loans: PayrollLoans }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [userId, setUserId] = useState("");
  const [amount, setAmount] = useState(Number.NaN);
  const [installment, setInstallment] = useState(Number.NaN);
  const [startMonth, setStartMonth] = useState("");
  const [purpose, setPurpose] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const done = useDone("Kasbon dicatat dan dikirim untuk persetujuan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(requestLoanAction, {
    onSuccess: done,
  });
  const months =
    !Number.isNaN(amount) && !Number.isNaN(installment) && installment > 0
      ? Math.ceil(amount / installment)
      : null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setId(crypto.randomUUID());
          setUserId("");
          setAmount(Number.NaN);
          setInstallment(Number.NaN);
          setStartMonth(loans.months[1]?.value ?? loans.months[0]?.value ?? "");
          setPurpose("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title="Catat kasbon"
      description="Dipotong dari gaji setelah disetujui."
      icon={Wallet01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" disabled={setup.employees.length === 0}>
          <Icon icon={PlusSignIcon} size={16} />
          Catat kasbon
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Catat kasbon"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = requestLoanSchema.safeParse({
            id,
            userId,
            amount: numberOrNull(amount),
            installment: numberOrNull(installment),
            startMonth,
            purpose,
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
          id="kasbon-karyawan"
          label="Karyawan"
          value={userId}
          options={setup.employees.map((employee) => ({
            value: employee.userId,
            label: `${employee.fullName}, ${employee.nip}`,
          }))}
          error={errors.userId}
          onChange={setUserId}
        />
        <AmountField
          id="kasbon-nominal"
          label="Nominal kasbon"
          value={amount}
          error={errors.amount}
          onChange={setAmount}
        />
        <AmountField
          id="kasbon-cicilan"
          label="Cicilan per bulan"
          value={installment}
          error={errors.installment}
          onChange={setInstallment}
        />
        <Choice
          id="kasbon-mulai"
          label="Mulai potong gaji"
          value={startMonth}
          options={loans.months}
          error={errors.startMonth}
          onChange={setStartMonth}
        />
        {months ? (
          <p role="status" className="text-xs text-muted-foreground tabular-nums">
            {`Lunas dalam ${String(months)} kali potong gaji.`}
          </p>
        ) : null}
        <TextField
          label="Keperluan"
          value={purpose}
          error={errors.purpose}
          onChange={(event) => {
            setPurpose(event.target.value);
          }}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          saveLabel="Kirim untuk persetujuan"
          busyLabel="Mengirim"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

function CloseLoanDialog({ loan, status }: { loan: PayrollLoan; status: "dibatalkan" | "lunas" }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const paid = status === "lunas";
  const done = useDone(paid ? "Kasbon ditandai lunas." : "Kasbon dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(closeLoanAction, {
    onSuccess: done,
  });
  const prefix = `${paid ? "lunas" : "batal"}-kasbon-${loan.id}`;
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
      title={paid ? `Tandai lunas ${loan.number}` : `Batalkan ${loan.number}`}
      description={
        paid
          ? `Sisa ${formatRupiah(loan.remaining)} tidak dipotong lagi dari gaji.`
          : "Kasbon tidak dipotong dari gaji."
      }
      icon={paid ? CheckmarkCircle02Icon : Cancel01Icon}
      tone={paid ? "primary" : "danger"}
      busy={isExecuting}
      trigger={
        <Button type="button" variant={paid ? "outline" : "danger-outline"}>
          <Icon icon={paid ? CheckmarkCircle02Icon : Cancel01Icon} size={16} />
          {paid ? "Tandai lunas" : "Batalkan"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={paid ? `Tandai lunas ${loan.number}` : `Batalkan ${loan.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = closeLoanSchema.safeParse({ id: loan.id, status, note });
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <NoteField
          id={`${prefix}-alasan`}
          label={paid ? "Keterangan pelunasan" : "Alasan"}
          value={note}
          error={errors.note}
          onChange={setNote}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          tone={paid ? "primary" : "danger"}
          saveLabel={paid ? "Tandai lunas" : "Batalkan kasbon"}
          busyLabel="Menyimpan"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

const STATUS_VARIANT: Record<PayrollLoan["status"], "outline" | "secondary" | "destructive"> = {
  menunggu: "outline",
  disetujui: "secondary",
  ditolak: "destructive",
  dibatalkan: "outline",
  lunas: "secondary",
};

function LoanCard({ loan }: { loan: PayrollLoan }) {
  const cancellable =
    (loan.status === "menunggu" || loan.status === "disetujui") && loan.deducted === 0;
  const payable = loan.status === "disetujui" && loan.remaining > 0;
  const closing = loan.status === "lunas" || loan.status === "dibatalkan";
  return (
    <DetailCard
      itemLabel={`Kasbon ${loan.number}`}
      title={loan.fullName}
      meta={`${loan.number}, ${formatRupiah(loan.amount)}, sisa ${formatRupiah(loan.remaining)}`}
      leading={
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
          <Icon icon={Wallet01Icon} size={20} />
        </span>
      }
      status={
        <Badge variant={STATUS_VARIANT[loan.status]}>
          {EMPLOYEE_LOAN_STATUS_LABEL[loan.status]}
        </Badge>
      }
      dialogTitle={`Kasbon ${loan.number}`}
      dialogDescription={loan.fullName}
      dialogIcon={Wallet01Icon}
      actions={
        cancellable || payable ? (
          <>
            {cancellable ? <CloseLoanDialog loan={loan} status="dibatalkan" /> : null}
            {payable ? <CloseLoanDialog loan={loan} status="lunas" /> : null}
          </>
        ) : undefined
      }
    >
      <DetailSection title="Rincian">
        <DetailRows
          rows={[
            ["Nominal", formatRupiah(loan.amount)],
            ["Cicilan per bulan", formatRupiah(loan.installment)],
            ["Mulai potong", formatMonth(loan.startMonth)],
            ["Sudah dipotong", formatRupiah(loan.deducted)],
            ["Sisa", formatRupiah(loan.remaining)],
            ["Keperluan", loan.purpose],
            ["Dicatat", formatDateTimeWIB(loan.createdAt)],
          ]}
        />
      </DetailSection>
      {loan.decidedAt ? (
        <DetailSection title="Keputusan">
          <DetailRows
            rows={[
              [EMPLOYEE_LOAN_STATUS_LABEL[loan.status], formatDateTimeWIB(loan.decidedAt)],
              ...(loan.decisionNote ? [["Catatan", loan.decisionNote] as [string, string]] : []),
            ]}
          />
        </DetailSection>
      ) : null}
      {closing && loan.closedAt ? (
        <DetailSection title={loan.status === "lunas" ? "Pelunasan" : "Pembatalan"}>
          <DetailRows
            rows={[
              ["Tanggal", formatDateTimeWIB(loan.closedAt)],
              ["Keterangan", loan.closeNote ?? "-"],
            ]}
          />
        </DetailSection>
      ) : null}
      {loan.deductions.length > 0 ? (
        <DetailSection title="Potongan gaji">
          <DetailRows
            rows={loan.deductions.map(
              (item) => [item.periodTitle, formatRupiah(item.amount)] as [string, string],
            )}
          />
        </DetailSection>
      ) : null}
    </DetailCard>
  );
}

export function PayrollLoansView({ setup, loans }: { setup: PayrollSetup; loans: PayrollLoans }) {
  const running = loans.loans.filter((loan) => loan.status === "disetujui");
  const waiting = loans.loans.filter((loan) => loan.status === "menunggu").length;
  const outstanding = running.reduce((total, loan) => total + loan.remaining, 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Kasbon karyawan</h2>
        <RequestLoanDialog setup={setup} loans={loans} />
      </div>
      <StatStrip columns={3} aria-label="Ringkasan kasbon" role="group">
        <StatCard
          icon={Wallet01Icon}
          tone="green"
          label="Berjalan"
          value={String(running.length)}
        />
        <StatCard
          icon={MoneyBag02Icon}
          tone="violet"
          label="Sisa kasbon"
          value={formatRupiah(outstanding)}
        />
        <StatCard icon={Clock01Icon} tone="amber" label="Menunggu" value={String(waiting)} />
      </StatStrip>
      {loans.loans.length === 0 ? (
        <EmptyState
          title="Belum ada kasbon."
          description="Kasbon yang disetujui dipotong otomatis dari draf gaji."
        />
      ) : (
        <ul aria-label="Daftar kasbon" className="grid gap-3 lg:grid-cols-2">
          {loans.loans.map((loan) => (
            <LoanCard key={loan.id} loan={loan} />
          ))}
        </ul>
      )}
    </div>
  );
}
