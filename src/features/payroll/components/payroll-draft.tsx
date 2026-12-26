"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Alert02Icon,
  Invoice01Icon,
  MoneyReceive02Icon,
  MoneySend02Icon,
  UserGroupIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Choice } from "@/components/shared/form-bits";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import {
  PAYROLL_LINE_KINDS,
  PAYROLL_LINE_KIND_LABEL,
  PAYROLL_PERIOD_STATUS_LABEL,
} from "@/config/payroll";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import { minutesLabel } from "../engine";
import type { PayrollDrafts, PayrollSlip } from "../types";
import {
  AddLineDialog,
  CreateDraftDialog,
  DeleteDraftDialog,
  EditLineDialog,
  RecalculateDraftDialog,
  RemoveLineDialog,
  ResetLineDialog,
} from "./payroll-draft-dialogs";

const panel = "rounded-xl border border-(--line-strong) bg-card";
const decimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const days = (value: number) => `${decimal.format(value)} hari`;

function attendanceRows(slip: PayrollSlip): [string, string][] {
  const facts = slip.facts;
  if (!facts) return [];
  const rows: [string, string][] = [
    ["Hari kerja", `${decimal.format(facts.employedWorkdays)} dari ${String(facts.workdays)} hari`],
    [
      "Hadir",
      facts.pendingDays > 0
        ? `${days(facts.presentDays)}, termasuk ${days(facts.pendingDays)} yang belum berjalan`
        : days(facts.presentDays),
    ],
  ];
  if (facts.absentDays > 0) rows.push(["Tidak hadir", days(facts.absentDays)]);
  if (facts.paidLeaveDays > 0) rows.push(["Cuti dibayar", days(facts.paidLeaveDays)]);
  if (facts.unpaidLeaveDays > 0) rows.push(["Izin tanpa upah", days(facts.unpaidLeaveDays)]);
  if (facts.lateCount > 0)
    rows.push(["Terlambat", `${String(facts.lateCount)} kali, ${minutesLabel(facts.lateMinutes)}`]);
  if (facts.earlyCount > 0)
    rows.push([
      "Pulang awal",
      `${String(facts.earlyCount)} kali, ${minutesLabel(facts.earlyMinutes)}`,
    ]);
  if (facts.halfDays > 0) rows.push(["Setengah hari", `${String(facts.halfDays)} kali`]);
  if (facts.overtimeCount > 0)
    rows.push([
      "Lembur",
      `${String(facts.overtimeCount)} pengajuan, ${minutesLabel(facts.overtimeMinutes)}`,
    ]);
  return rows;
}

function SlipCard({ slip, editable }: { slip: PayrollSlip; editable: boolean }) {
  return (
    <DetailCard
      itemLabel={`Slip ${slip.fullName}`}
      title={slip.fullName}
      meta={`Take home pay ${formatRupiah(slip.net)}`}
      leading={
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
          <Icon icon={Invoice01Icon} size={20} />
        </span>
      }
      status={slip.warnings.length > 0 ? <Badge variant="outline">Perlu dicek</Badge> : undefined}
      dialogTitle={slip.fullName}
      dialogDescription={`${slip.nip}${slip.positionName ? `, ${slip.positionName}` : ""}, PTKP ${slip.ptkpStatus}`}
      dialogIcon={Invoice01Icon}
      actions={editable ? <AddLineDialog slip={slip} /> : undefined}
    >
      {slip.warnings.length > 0 ? (
        <div
          role="alert"
          className="grid gap-1 rounded-lg border border-destructive/40 px-3 py-2 text-xs text-destructive"
        >
          {slip.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}
      <DetailSection title="Ringkasan">
        <DetailRows
          rows={[
            ["Pendapatan", formatRupiah(slip.gross)],
            ["Potongan", formatRupiah(slip.deductions)],
            ["Take home pay", formatRupiah(slip.net)],
            ["Iuran perusahaan", formatRupiah(slip.employerContributions)],
            ["Dasar PPh 21", formatRupiah(slip.taxGross)],
            [
              "Rekening",
              slip.bank ? `${slip.bank.name} ${slip.bank.accountNumber}` : "Belum diisi",
            ],
          ]}
        />
      </DetailSection>
      {slip.facts ? (
        <DetailSection title="Kehadiran">
          <DetailRows rows={attendanceRows(slip)} />
        </DetailSection>
      ) : null}
      {PAYROLL_LINE_KINDS.map((kind) => {
        const lines = slip.lines.filter((line) => line.kind === kind);
        if (lines.length === 0) return null;
        return (
          <DetailSection key={kind} title={PAYROLL_LINE_KIND_LABEL[kind]}>
            <ul
              aria-label={`${PAYROLL_LINE_KIND_LABEL[kind]} ${slip.fullName}`}
              className={`divide-y divide-(--line-soft) overflow-hidden ${panel}`}
            >
              {lines.map((line) => {
                const changed = line.note !== null && line.autoAmount !== null;
                return (
                  <li
                    key={line.code}
                    aria-label={`${line.label} ${slip.fullName}`}
                    className="flex items-start justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="grid min-w-0 gap-0.5">
                      <span className="text-[0.8125rem] font-semibold">{line.label}</span>
                      {line.source ? (
                        <span className="text-muted-foreground tabular-nums">{line.source}</span>
                      ) : null}
                      {line.note ? (
                        <span className="text-muted-foreground">
                          {changed && line.autoAmount !== line.amount
                            ? `Diubah dari ${formatRupiah(line.autoAmount ?? 0)}: ${line.note}`
                            : line.note}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span className="text-right text-[0.8125rem] font-semibold tabular-nums">
                        {formatRupiah(line.amount)}
                      </span>
                      {editable ? (
                        <>
                          <EditLineDialog slip={slip} line={line} />
                          {changed ? <ResetLineDialog slip={slip} line={line} /> : null}
                          {line.autoAmount === null ? (
                            <RemoveLineDialog slip={slip} line={line} />
                          ) : null}
                        </>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </DetailSection>
        );
      })}
    </DetailCard>
  );
}

export function PayrollDraftView({ drafts }: { drafts: PayrollDrafts }) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const selected = drafts.selected;
  const needle = query.trim().toLowerCase();
  const slips = (selected?.slips ?? []).filter(
    (slip) =>
      !needle ||
      slip.fullName.toLowerCase().includes(needle) ||
      slip.nip.toLowerCase().includes(needle),
  );
  const total = (pick: (slip: PayrollSlip) => number) =>
    (selected?.slips ?? []).reduce((sum, slip) => sum + pick(slip), 0);
  const flagged = (selected?.slips ?? []).filter((slip) => slip.warnings.length > 0).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {drafts.periods.length > 0 && selected ? (
          <div className="w-full sm:max-w-xs">
            <Choice
              id="periode-gaji"
              label="Periode gaji"
              value={`${String(selected.year)}-${String(selected.month).padStart(2, "0")}`}
              options={drafts.periods.map((period) => ({
                value: `${String(period.year)}-${String(period.month).padStart(2, "0")}`,
                label: `${period.title}, ${PAYROLL_PERIOD_STATUS_LABEL[period.status].toLowerCase()}`,
              }))}
              onChange={(value) => {
                router.push(`${pathname}?periode=${value}`);
              }}
            />
          </div>
        ) : (
          <h2 className="text-sm font-semibold">Draf gaji</h2>
        )}
        <CreateDraftDialog options={drafts.options} />
      </div>
      {!selected ? (
        <EmptyState
          title="Belum ada draf gaji."
          description="Buat draf untuk menghitung gaji dari absensi, cuti, dan lembur."
        />
      ) : (
        <section
          aria-label={`Gaji ${selected.title}`}
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
        >
          <div className={`grid gap-3 p-3.5 ${panel}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-0.5">
                <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {`Gaji ${selected.title}`}
                  <Badge variant="outline">{PAYROLL_PERIOD_STATUS_LABEL[selected.status]}</Badge>
                </h2>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {`${formatDateWIB(selected.startsOn)} sampai ${formatDateWIB(selected.endsOn)}, gajian ${formatDateWIB(selected.payOn)}`}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {`Dihitung ${formatDateTimeWIB(selected.calculatedAt)}`}
                </p>
              </div>
              {selected.editable && selected.latest ? (
                <div className="flex flex-wrap gap-2">
                  <DeleteDraftDialog period={selected} />
                  <RecalculateDraftDialog period={selected} />
                </div>
              ) : null}
            </div>
            {selected.editable && !selected.latest ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon icon={Alert02Icon} size={16} />
                Periode sesudahnya sudah dibuat. Koreksi absensi masuk ke periode terbaru.
              </p>
            ) : null}
          </div>
          <StatStrip columns={4} aria-label={`Ringkasan gaji ${selected.title}`} role="group">
            <StatCard
              icon={UserGroupIcon}
              tone="green"
              label="Karyawan"
              value={String(selected.slips.length)}
            />
            <StatCard
              icon={MoneyReceive02Icon}
              tone="violet"
              label="Pendapatan"
              value={formatRupiah(total((slip) => slip.gross))}
            />
            <StatCard
              icon={MoneySend02Icon}
              tone="amber"
              label="Potongan"
              value={formatRupiah(total((slip) => slip.deductions))}
            />
            <StatCard
              icon={Wallet01Icon}
              tone="blue"
              label="Take home pay"
              value={formatRupiah(total((slip) => slip.net))}
            />
          </StatStrip>
          {flagged > 0 ? (
            <p className="flex items-center gap-2 text-xs text-destructive">
              <Icon icon={Alert02Icon} size={16} />
              {`${String(flagged)} slip perlu dicek sebelum diajukan.`}
            </p>
          ) : null}
          <div className="w-full sm:max-w-xs">
            <TextField
              label="Cari nama atau NIP"
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </div>
          {slips.length === 0 ? (
            <EmptyState
              title={needle ? "Karyawan tidak ditemukan." : "Belum ada karyawan berkontrak."}
              description={
                needle
                  ? "Coba nama atau NIP lain."
                  : "Karyawan dengan kontrak kerja yang berlaku di periode ini tampil di sini."
              }
            />
          ) : (
            <ul
              aria-label="Rincian gaji karyawan"
              className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
            >
              {slips.map((slip) => (
                <SlipCard key={slip.id} slip={slip} editable={selected.editable} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
