"use client";

import { useState } from "react";
import {
  Alert02Icon,
  BankIcon,
  Money03Icon,
  TaxesIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EMPLOYMENT_STATUS_LABEL } from "@/config/hr";
import {
  BPJS_PROGRAMS,
  BPJS_PROGRAM_LABEL,
  PAYROLL_COMPONENT_KIND_LABEL,
  PAYROLL_LATE_MODE_LABEL,
  PPH21_SCHEMES,
  PPH21_SCHEME_LABEL,
  type Pph21Scheme,
} from "@/config/payroll";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import type {
  EmployeeComponent,
  PayrollDrafts,
  PayrollEmployee,
  PayrollLoans,
  PayrollSetup,
} from "../types";
import {
  bracketGaps,
  bracketsOf,
  componentDefaultLabel,
  componentFacts,
  currentBpjsRates,
  employeeComponentLabel,
  payrollPeriod,
  percentLabel,
  wageOf,
} from "../utils";
import {
  BpjsRateDialog,
  BracketDialog,
  ComponentDialog,
  EmployeeComponentDialog,
  EmployeeTaxDialog,
  EndEmployeeComponentDialog,
  PayrollSettingsDialog,
  Pph21SettingsDialog,
  PtkpDialog,
  RemoveBpjsRateDialog,
  RemoveBracketDialog,
  RemoveComponentDialog,
} from "./payroll-dialogs";
import { PayrollDraftView } from "./payroll-draft";
import { PayrollLoansView } from "./payroll-loans";

type View = "draf" | "kasbon" | "karyawan" | "komponen" | "aturan" | "bpjs" | "pph21";

const VIEW_LABEL: Record<View, string> = {
  draf: "Draf gaji",
  kasbon: "Kasbon",
  karyawan: "Karyawan",
  komponen: "Komponen",
  aturan: "Aturan",
  bpjs: "Tarif BPJS",
  pph21: "PPh 21",
};

const panel = "rounded-xl border border-(--line-strong) bg-card";
const rows = "divide-y divide-(--line-soft) overflow-hidden";

function periodLabel(component: EmployeeComponent) {
  return component.effectiveTo
    ? `${formatDateWIB(component.effectiveFrom)} sampai ${formatDateWIB(component.effectiveTo)}`
    : `Mulai ${formatDateWIB(component.effectiveFrom)}`;
}

function bpjsLabel(employee: PayrollEmployee) {
  const { settings } = employee;
  const parts = [
    settings.bpjsKesehatan ? "Kesehatan" : null,
    settings.bpjsJht ? "JHT" : null,
    settings.bpjsJp ? "JP" : null,
    settings.bpjsJkkJkm ? "JKK dan JKM" : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Tidak ikut";
}

function EmployeeCard({ employee, setup }: { employee: PayrollEmployee; setup: PayrollSetup }) {
  const wage = wageOf(employee.contract);
  const past = employee.history.filter(
    (item) => item.effectiveTo !== null && item.effectiveTo < setup.today,
  );
  return (
    <DetailCard
      itemLabel={`Gaji ${employee.fullName}`}
      title={employee.fullName}
      meta={
        employee.contract
          ? `${employee.nip}, upah ${formatRupiah(wage)}`
          : `${employee.nip}, belum ada kontrak kerja`
      }
      leading={
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
          <Icon icon={Money03Icon} size={20} />
        </span>
      }
      status={<Badge variant="outline">{employee.settings.ptkpStatus}</Badge>}
      dialogTitle={employee.fullName}
      dialogDescription={`${employee.nip}, ${EMPLOYMENT_STATUS_LABEL[employee.employmentStatus]}`}
      dialogIcon={Money03Icon}
      actions={
        <>
          <EmployeeTaxDialog employee={employee} />
          <EmployeeComponentDialog
            employee={employee}
            components={setup.components}
            today={setup.today}
          />
        </>
      }
    >
      <DetailSection title="Upah dari kontrak kerja">
        {employee.contract ? (
          <DetailRows
            rows={[
              ["Kontrak", employee.contract.number],
              ["Gaji pokok", formatRupiah(employee.contract.baseSalary)],
              ["Tunjangan tetap", formatRupiah(employee.contract.fixedAllowance)],
              [
                "Berlaku",
                employee.contract.endsOn
                  ? `${formatDateWIB(employee.contract.startsOn)} sampai ${formatDateWIB(employee.contract.endsOn)}`
                  : `Mulai ${formatDateWIB(employee.contract.startsOn)}`,
              ],
            ]}
          />
        ) : (
          <p className="text-[0.8125rem] text-muted-foreground">
            Buat kontrak kerja di menu Karyawan supaya gaji bisa dihitung.
          </p>
        )}
      </DetailSection>
      <DetailSection title="Pembayaran dan pajak">
        <DetailRows
          rows={[
            [
              "Rekening",
              employee.bank
                ? `${employee.bank.name} ${employee.bank.accountNumber}${employee.bank.accountName ? `, ${employee.bank.accountName}` : ""}`
                : "Belum diisi",
            ],
            ["NPWP", employee.hasNpwp ? "Sudah diisi" : "Belum diisi"],
            ["PTKP", employee.settings.ptkpStatus],
            ["PPh 21", employee.settings.pph21 ? "Dipotong" : "Tidak dipotong"],
            ["BPJS", bpjsLabel(employee)],
          ]}
        />
      </DetailSection>
      <DetailSection title="Komponen berjalan">
        {employee.components.length === 0 ? (
          <p className="text-[0.8125rem] text-muted-foreground">Belum ada komponen tambahan.</p>
        ) : (
          <ul aria-label={`Komponen ${employee.fullName}`} className={`${panel} ${rows}`}>
            {employee.components.map((item) => (
              <li
                key={item.id}
                aria-label={`${item.name} ${employee.fullName}`}
                className="grid gap-2 px-3 py-2.5 text-xs"
              >
                <span className="grid gap-0.5">
                  <span className="text-[0.8125rem] font-semibold">{item.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {`${PAYROLL_COMPONENT_KIND_LABEL[item.kind]}, ${employeeComponentLabel(item)}. ${periodLabel(item)}`}
                  </span>
                  {item.note ? <span className="text-muted-foreground">{item.note}</span> : null}
                </span>
                <span className="flex flex-wrap justify-end gap-2">
                  <EndEmployeeComponentDialog
                    item={item}
                    employeeName={employee.fullName}
                    today={setup.today}
                  />
                  <EmployeeComponentDialog
                    employee={employee}
                    components={setup.components}
                    today={setup.today}
                    item={item}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </DetailSection>
      {past.length > 0 ? (
        <DetailSection title="Riwayat komponen">
          <ul aria-label={`Riwayat komponen ${employee.fullName}`} className="grid gap-1.5 text-xs">
            {past.map((item) => (
              <li key={item.id} className="text-muted-foreground tabular-nums">
                {`${item.name}, ${employeeComponentLabel(item)}. ${periodLabel(item)}`}
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}
    </DetailCard>
  );
}

function Employees({ setup }: { setup: PayrollSetup }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = setup.employees.filter(
    (employee) =>
      !needle ||
      employee.fullName.toLowerCase().includes(needle) ||
      employee.nip.toLowerCase().includes(needle),
  );
  const noContract = setup.employees.filter((employee) => !employee.contract).length;
  const noBank = setup.employees.filter((employee) => !employee.bank).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatStrip columns={3} aria-label="Kesiapan data gaji" role="group">
        <StatCard
          icon={UserGroupIcon}
          tone="green"
          label="Karyawan"
          value={String(setup.employees.length)}
        />
        <StatCard
          icon={Alert02Icon}
          tone="amber"
          label="Tanpa kontrak kerja"
          value={String(noContract)}
        />
        <StatCard icon={BankIcon} tone="violet" label="Tanpa rekening" value={String(noBank)} />
      </StatStrip>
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
      {visible.length === 0 ? (
        <EmptyState
          title={needle ? "Karyawan tidak ditemukan." : "Belum ada karyawan."}
          description={
            needle ? "Coba nama atau NIP lain." : "Karyawan dari menu Karyawan tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Daftar gaji karyawan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((employee) => (
            <EmployeeCard key={employee.userId} employee={employee} setup={setup} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Components({ setup }: { setup: PayrollSetup }) {
  const usage = new Map<string, number>();
  for (const employee of setup.employees)
    for (const item of employee.components)
      usage.set(item.componentId, (usage.get(item.componentId) ?? 0) + 1);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Komponen gaji</h2>
        <ComponentDialog />
      </div>
      <ul
        aria-label="Daftar komponen gaji"
        className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
      >
        {setup.components.map((component) => {
          const used = usage.get(component.id) ?? 0;
          return (
            <DetailCard
              key={component.id}
              itemLabel={`Komponen ${component.name}`}
              title={component.name}
              meta={componentDefaultLabel(component)}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={Money03Icon} size={20} />
                </span>
              }
              status={
                <Badge variant="outline">{PAYROLL_COMPONENT_KIND_LABEL[component.kind]}</Badge>
              }
              dialogTitle={component.name}
              dialogDescription={PAYROLL_COMPONENT_KIND_LABEL[component.kind]}
              dialogIcon={Money03Icon}
              actions={
                component.systemKey ? undefined : (
                  <>
                    <RemoveComponentDialog component={component} usedBy={used} />
                    <ComponentDialog component={component} />
                  </>
                )
              }
            >
              <DetailRows
                rows={[
                  ["Nilai bawaan", componentDefaultLabel(component)],
                  ["Sifat", componentFacts(component)],
                  [
                    "Dipakai",
                    component.systemKey ? "Semua karyawan berkontrak" : `${String(used)} karyawan`,
                  ],
                ]}
              />
            </DetailCard>
          );
        })}
      </ul>
    </div>
  );
}

function Rules({ setup }: { setup: PayrollSetup }) {
  const { settings, today } = setup;
  const period = payrollPeriod(settings, Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  const late = settings.deductLate
    ? settings.lateMode === "per_kejadian"
      ? `${formatRupiah(settings.lateAmount)} per kejadian setelah toleransi`
      : `${PAYROLL_LATE_MODE_LABEL.per_menit} setelah toleransi`
    : "Tidak dipotong";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section aria-label="Aturan gaji" className={`grid gap-3 p-3.5 ${panel}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Periode dan potongan</h2>
          <PayrollSettingsDialog settings={settings} today={today} />
        </div>
        <DetailRows
          rows={[
            [
              "Periode",
              settings.periodStartDay === 1
                ? "Tanggal 1 sampai akhir bulan"
                : `Tanggal ${String(settings.periodStartDay)} sampai ${String(settings.periodStartDay - 1)} bulan berikutnya`,
            ],
            [
              "Gajian",
              `Tanggal ${String(settings.payDay)} ${settings.payNextMonth ? "bulan berikutnya" : "bulan yang sama"}, maju ke hari kerja sebelumnya kalau libur`,
            ],
            [
              "Periode ini",
              `${formatDateWIB(period.start)} sampai ${formatDateWIB(period.end)}, gajian ${formatDateWIB(period.payOn)}`,
            ],
            ["Terlambat", late],
            ["Toleransi", "Mengikuti jadwal kerja di Absensi"],
            ["Pulang cepat", settings.deductEarlyLeave ? "Dipotong per menit" : "Tidak dipotong"],
            [
              "Setengah hari",
              `Terlambat atau pulang cepat lebih dari ${String(settings.halfDayMinutes)} menit`,
            ],
            ["Tidak hadir", settings.deductAbsent ? "Dipotong upah sehari" : "Tidak dipotong"],
            [
              "Lupa absen pulang",
              settings.forgotClockOutPresent ? "Tetap dihitung hadir" : "Tidak dihitung hadir",
            ],
            ["Batas potongan", `${String(settings.maxDeductionPercent)}% dari upah sebulan`],
            [
              "Teguran",
              settings.lateReminderCount > 0
                ? `Setelah terlambat ${String(settings.lateReminderCount)} kali sebulan`
                : "Tidak dikirim",
            ],
            ["Upah harian", "Upah sebulan dibagi hari kerja sesuai jadwal"],
            ["BPJS", settings.bpjsEnabled ? "Dihitung" : "Tidak dihitung"],
            ["PPh 21", settings.pph21Enabled ? "Dihitung" : "Tidak dihitung"],
          ]}
        />
      </section>
      <section aria-label="Aturan PPh 21" className={`grid gap-3 p-3.5 ${panel}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">PPh 21</h2>
          <Pph21SettingsDialog settings={settings} />
        </div>
        <DetailRows
          rows={[
            [
              "Biaya jabatan",
              `${percentLabel(settings.jobCostPercent)}, paling banyak ${formatRupiah(settings.jobCostAnnualMax)} setahun`,
            ],
            ["Harian", `Bebas pajak sampai ${formatRupiah(settings.dailyFreeMax)} sehari`],
            [
              "Tarif harian",
              `${percentLabel(settings.dailyRate)} sampai ${formatRupiah(settings.dailyMax)} sehari`,
            ],
            ["Januari sampai November", "Tarif efektif bulanan (TER)"],
            ["Desember", "Tarif pasal 17 setahun dikurangi PPh 21 yang sudah dipotong"],
          ]}
        />
      </section>
    </div>
  );
}

function BpjsRates({ setup }: { setup: PayrollSetup }) {
  const current = currentBpjsRates(setup.bpjsRates, setup.today);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Tarif BPJS</h2>
        <BpjsRateDialog today={setup.today} current={current} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
        {BPJS_PROGRAMS.map((program) => {
          const list = setup.bpjsRates.filter((rate) => rate.program === program);
          const active = current.get(program);
          return (
            <section
              key={program}
              aria-label={BPJS_PROGRAM_LABEL[program]}
              className={`grid content-start ${panel}`}
            >
              <h3 className="border-b border-(--line-soft) bg-(--band-soft) px-3.5 py-2.5 text-[0.8125rem] font-semibold">
                {BPJS_PROGRAM_LABEL[program]}
              </h3>
              <ul className={rows}>
                {list.map((rate) => (
                  <li
                    key={rate.id}
                    aria-label={`Tarif ${BPJS_PROGRAM_LABEL[program]} ${formatDateWIB(rate.effectiveFrom)}`}
                    className="flex items-start justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <span className="grid gap-0.5">
                      <span className="font-medium tabular-nums">
                        {`Perusahaan ${percentLabel(rate.employerPercent)}, karyawan ${percentLabel(rate.employeePercent)}`}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {`Mulai ${formatDateWIB(rate.effectiveFrom)}${rate.wageCap ? `, batas upah ${formatRupiah(rate.wageCap)}` : ""}`}
                      </span>
                      {rate.note ? (
                        <span className="text-muted-foreground">{rate.note}</span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {active?.id === rate.id ? <Badge variant="outline">Berlaku</Badge> : null}
                      {list.length > 1 ? <RemoveBpjsRateDialog rate={rate} /> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Pph21({ setup }: { setup: PayrollSetup }) {
  const [scheme, setScheme] = useState<Pph21Scheme>("A");
  const list = bracketsOf(setup.brackets, scheme);
  const gaps = bracketGaps(setup.brackets, scheme);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section aria-label="PTKP" className={`grid content-start ${panel}`}>
        <h2 className="border-b border-(--line-soft) bg-(--band-soft) px-3.5 py-2.5 text-[0.8125rem] font-semibold">
          PTKP dan kategori TER
        </h2>
        <ul className={`${rows} sm:grid sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4`}>
          {setup.ptkp.map((row) => (
            <li
              key={row.status}
              aria-label={`PTKP ${row.status}`}
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <span className="grid gap-0.5">
                <span className="font-semibold">{row.status}</span>
                <span className="text-muted-foreground tabular-nums">
                  {`${formatRupiah(row.annualAmount)} setahun, TER ${row.category}`}
                </span>
              </span>
              <PtkpDialog ptkp={row} />
            </li>
          ))}
        </ul>
      </section>
      <div role="group" aria-label="Tabel tarif" className="flex flex-wrap gap-2">
        {PPH21_SCHEMES.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={scheme === value ? "default" : "outline"}
            aria-pressed={scheme === value}
            onClick={() => {
              setScheme(value);
            }}
          >
            {PPH21_SCHEME_LABEL[value]}
          </Button>
        ))}
      </div>
      {gaps.length > 0 ? (
        <div
          role="alert"
          className="grid gap-1 rounded-lg border border-destructive/40 px-3 py-2 text-xs text-destructive"
        >
          {gaps.map((gap) => (
            <p key={gap}>{gap}</p>
          ))}
        </div>
      ) : null}
      <section aria-label={PPH21_SCHEME_LABEL[scheme]} className={`grid content-start ${panel}`}>
        <div className="flex items-center justify-between gap-3 border-b border-(--line-soft) bg-(--band-soft) px-3.5 py-2">
          <h2 className="text-[0.8125rem] font-semibold">
            {`${PPH21_SCHEME_LABEL[scheme]}, ${String(list.length)} lapisan`}
          </h2>
          <BracketDialog scheme={scheme} />
        </div>
        <ul className={rows}>
          {list.map((bracket) => (
            <li
              key={bracket.id}
              aria-label={`Lapisan ${formatRupiah(bracket.lowerBound)}`}
              className="flex items-center justify-between gap-2 px-3.5 py-1.5 text-xs"
            >
              <span className="min-w-0 text-muted-foreground tabular-nums">
                {bracket.upperBound === null
                  ? bracket.lowerBound === 0
                    ? "Semua penghasilan"
                    : `Di atas ${formatRupiah(bracket.lowerBound - 1)}`
                  : `${formatRupiah(bracket.lowerBound)} sampai ${formatRupiah(bracket.upperBound)}`}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <span className="w-14 text-right font-semibold tabular-nums">
                  {percentLabel(bracket.rate)}
                </span>
                <BracketDialog scheme={scheme} bracket={bracket} />
                <RemoveBracketDialog bracket={bracket} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon icon={TaxesIcon} size={16} />
        TER mengikuti PP 58/2023 dan PMK 168/2023, tarif pasal 17 mengikuti UU HPP.
      </p>
    </div>
  );
}

export function PayrollSetupView({
  setup,
  drafts,
  loans,
}: {
  setup: PayrollSetup;
  drafts: PayrollDrafts;
  loans: PayrollLoans;
}) {
  const [view, setView] = useState<View>("draf");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div role="group" aria-label="Tampilan gaji" className="flex flex-wrap gap-2">
        {(Object.keys(VIEW_LABEL) as View[]).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={view === value ? "default" : "outline"}
            aria-pressed={view === value}
            onClick={() => {
              setView(value);
            }}
          >
            {VIEW_LABEL[value]}
          </Button>
        ))}
      </div>
      {view === "draf" ? <PayrollDraftView drafts={drafts} /> : null}
      {view === "kasbon" ? <PayrollLoansView setup={setup} loans={loans} /> : null}
      {view === "karyawan" ? <Employees setup={setup} /> : null}
      {view === "komponen" ? <Components setup={setup} /> : null}
      {view === "aturan" ? <Rules setup={setup} /> : null}
      {view === "bpjs" ? <BpjsRates setup={setup} /> : null}
      {view === "pph21" ? <Pph21 setup={setup} /> : null}
    </div>
  );
}
