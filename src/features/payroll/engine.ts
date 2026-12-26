import type { EmploymentStatus } from "@/config/hr";
import type {
  BpjsProgram,
  PayrollCalc,
  PayrollComponentKind,
  PayrollLineKind,
  TerCategory,
} from "@/config/payroll";
import { formatRupiah } from "@/lib/format";
import type { PayrollSettings, Pph21Bracket } from "./types";

export type DraftDay = {
  date: string;
  workday: boolean;
  holiday: boolean;
  employed: boolean;
  contract: string | null;
  baseSalary: number;
  fixedAllowance: number;
  attendance: { lateMinutes: number; earlyMinutes: number; forgot: boolean } | null;
  leave: { name: string; paid: boolean; half: "pagi" | "siang" | null } | null;
};

export type DraftComponent = {
  componentId: string;
  name: string;
  kind: PayrollComponentKind;
  calc: PayrollCalc;
  amount: number | null;
  percent: number | null;
  taxable: boolean;
  bpjsBase: boolean;
  from: string;
  to: string | null;
};

export type DraftOvertime = {
  number: string;
  workDate: string;
  paidMinutes: number;
  weightedHours: number;
  hourlyWage: number;
};

export type DraftAdjustment = { periodId: string; label: string; amount: number };

export type DraftCommission = { payoutId: string; label: string; amount: number; paidOn: string };

export type DraftLoan = { id: string; number: string; installment: number; remaining: number };

export type DraftInputs = {
  userId: string;
  fullName: string;
  nip: string;
  positionName: string | null;
  employmentStatus: EmploymentStatus;
  attendanceRequired: boolean;
  exitOn: string | null;
  ptkpStatus: string;
  terCategory: TerCategory;
  ptkpAnnual: number;
  pph21: boolean;
  bpjsKesehatan: boolean;
  bpjsJht: boolean;
  bpjsJp: boolean;
  bpjsJkkJkm: boolean;
  bank: { name: string; accountNumber: string; accountName: string } | null;
  minutesPerDay: number;
  today: string;
  days: DraftDay[];
  components: DraftComponent[];
  overtime: DraftOvertime[];
  ytd: { months: number; taxGross: number; taxPension: number; pph21: number };
  adjustments: DraftAdjustment[];
  commissions: DraftCommission[];
  loans: DraftLoan[];
};

export type DraftRate = {
  employerPercent: number;
  employeePercent: number;
  wageCap: number | null;
};

export type DraftRules = {
  month: number;
  settings: Pick<
    PayrollSettings,
    | "deductLate"
    | "lateMode"
    | "lateAmount"
    | "deductEarlyLeave"
    | "halfDayMinutes"
    | "deductAbsent"
    | "forgotClockOutPresent"
    | "maxDeductionPercent"
    | "bpjsEnabled"
    | "pph21Enabled"
    | "jobCostPercent"
    | "jobCostAnnualMax"
    | "dailyFreeMax"
    | "dailyRate"
    | "dailyMax"
  >;
  bpjs: Partial<Record<BpjsProgram, DraftRate>>;
  brackets: Pick<Pph21Bracket, "scheme" | "lowerBound" | "upperBound" | "rate">[];
};

export type LineEdit = {
  code: string;
  kind: PayrollLineKind;
  label: string;
  amount: number;
  note: string;
  taxable: boolean;
  manual: boolean;
};

export type DraftLine = {
  code: string;
  kind: PayrollLineKind;
  label: string;
  source: string | null;
  amount: number;
  autoAmount: number | null;
  note: string | null;
  taxable: boolean;
  attendance: boolean;
  sortOrder: number;
};

export type DraftFacts = {
  workdays: number;
  employedWorkdays: number;
  presentDays: number;
  pendingDays: number;
  absentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  halfDays: number;
  lateCount: number;
  lateMinutes: number;
  earlyCount: number;
  earlyMinutes: number;
  overtimeCount: number;
  overtimeMinutes: number;
  capped: boolean;
  method: "ter" | "tahunan" | "harian" | "tidak";
};

export type DraftResult = {
  lines: DraftLine[];
  gross: number;
  deductions: number;
  net: number;
  employerContributions: number;
  taxGross: number;
  taxPension: number;
  pph21: number;
  facts: DraftFacts;
  warnings: string[];
};

const decimal = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const num = (value: number) => decimal.format(value);
const pct = (value: number) => `${num(value)}%`;

export function minutesLabel(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  if (value < 60) return `${String(value)} menit`;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest === 0 ? `${String(hours)} jam` : `${String(hours)} jam ${String(rest)} menit`;
}

export function progressiveTax(brackets: DraftRules["brackets"], taxable: number): number {
  const rows = brackets
    .filter((row) => row.scheme === "pasal17")
    .sort((left, right) => left.lowerBound - right.lowerBound);
  let tax = 0;
  for (const row of rows) {
    const floor = row.lowerBound === 0 ? 0 : row.lowerBound - 1;
    const ceiling = row.upperBound ?? Number.POSITIVE_INFINITY;
    const part = Math.min(taxable, ceiling) - floor;
    if (part > 0) tax += (part * row.rate) / 100;
  }
  return Math.floor(tax);
}

export function terRate(
  brackets: DraftRules["brackets"],
  category: TerCategory,
  amount: number,
): number | null {
  const found = brackets.find(
    (row) =>
      row.scheme === category &&
      amount >= row.lowerBound &&
      (row.upperBound === null || amount <= row.upperBound),
  );
  return found ? found.rate : null;
}

export function attendanceEffect(
  lines: Pick<DraftLine, "kind" | "autoAmount" | "attendance">[],
): number {
  return lines.reduce((total, line) => {
    if (!line.attendance || line.autoAmount === null) return total;
    if (line.kind === "pendapatan") return total + line.autoAmount;
    if (line.kind === "potongan") return total - line.autoAmount;
    return total;
  }, 0);
}

const CAPPED = ["setengah_hari", "terlambat", "pulang_awal"];
const DAILY_STATUSES: EmploymentStatus[] = ["harian", "magang"];

type Draft = Omit<DraftLine, "amount" | "autoAmount" | "note"> & { value: number };

export function computeSlip(
  rules: DraftRules,
  inputs: DraftInputs,
  edits: LineEdit[] = [],
): DraftResult {
  const s = rules.settings;
  const days = inputs.days;
  const scheduled = days.filter((day) => day.workday).length;
  const counts = (day: DraftDay) => (scheduled > 0 ? day.workday : true);
  const workdays = scheduled > 0 ? scheduled : Math.max(days.length, 1);
  const present = new Set<string>();
  const contracts = new Map<string, number>();
  const facts: DraftFacts = {
    workdays,
    employedWorkdays: 0,
    presentDays: 0,
    pendingDays: 0,
    absentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    halfDays: 0,
    lateCount: 0,
    lateMinutes: 0,
    earlyCount: 0,
    earlyMinutes: 0,
    overtimeCount: 0,
    overtimeMinutes: 0,
    capped: false,
    method: "tidak",
  };
  let baseSum = 0;
  let allowanceSum = 0;
  let absentAmount = 0;
  let unpaidAmount = 0;
  let halfAmount = 0;
  let lateAmount = 0;
  let earlyAmount = 0;
  let forgotAbsent = 0;
  let lastEmployed: DraftDay | null = null;
  const minutesPerDay = Math.max(inputs.minutesPerDay, 1);

  for (const day of days) {
    if (!day.employed) continue;
    lastEmployed = day;
    const paid = counts(day);
    const daily = (day.baseSalary + day.fixedAllowance) / workdays;
    if (paid) {
      facts.employedWorkdays += 1;
      baseSum += day.baseSalary / workdays;
      allowanceSum += day.fixedAllowance / workdays;
      if (day.contract) contracts.set(day.contract, (contracts.get(day.contract) ?? 0) + 1);
    }
    if (!inputs.attendanceRequired) {
      if (paid) present.add(day.date);
      continue;
    }
    const record = day.attendance;
    if (record) {
      if (record.forgot && !s.forgotClockOutPresent) {
        if (paid) {
          facts.absentDays += 1;
          forgotAbsent += 1;
          absentAmount += daily;
        }
        continue;
      }
      present.add(day.date);
      if (!paid) continue;
      const skipLate = day.leave !== null && day.leave.half !== "siang";
      const skipEarly = day.leave !== null && day.leave.half !== "pagi";
      if (s.deductLate && !skipLate && record.lateMinutes > 0) {
        if (record.lateMinutes > s.halfDayMinutes) {
          facts.halfDays += 1;
          halfAmount += daily / 2;
        } else {
          facts.lateCount += 1;
          facts.lateMinutes += record.lateMinutes;
          lateAmount +=
            s.lateMode === "per_kejadian"
              ? s.lateAmount
              : (record.lateMinutes * daily) / minutesPerDay;
        }
      }
      if (s.deductEarlyLeave && !skipEarly && !record.forgot && record.earlyMinutes > 0) {
        if (record.earlyMinutes > s.halfDayMinutes) {
          facts.halfDays += 1;
          halfAmount += daily / 2;
        } else {
          facts.earlyCount += 1;
          facts.earlyMinutes += record.earlyMinutes;
          earlyAmount += (record.earlyMinutes * daily) / minutesPerDay;
        }
      }
      continue;
    }
    if (!paid) continue;
    if (day.date > inputs.today) {
      facts.pendingDays += 1;
      present.add(day.date);
      continue;
    }
    if (day.leave) {
      const portion = day.leave.half ? 0.5 : 1;
      if (day.leave.paid) facts.paidLeaveDays += portion;
      else {
        facts.unpaidLeaveDays += portion;
        unpaidAmount += daily * portion;
      }
      if (day.leave.half) {
        facts.absentDays += 0.5;
        absentAmount += daily / 2;
      }
      continue;
    }
    facts.absentDays += 1;
    absentAmount += daily;
  }
  facts.presentDays = present.size;

  const drafts: Draft[] = [];
  const add = (line: Draft) => {
    if (line.value > 0) drafts.push(line);
  };
  const full = facts.employedWorkdays === workdays;
  const contractNote =
    contracts.size > 1
      ? [...contracts.entries()]
          .map(([number, count]) => `${number} ${String(count)} hari`)
          .join(", ")
      : null;
  const wageSource = full
    ? contracts.size === 1
      ? `Kontrak ${[...contracts.keys()].join("")}`
      : `Penuh ${String(workdays)} hari kerja${contractNote ? `, ${contractNote}` : ""}`
    : `${num(facts.employedWorkdays)} dari ${String(workdays)} hari kerja${contractNote ? `, ${contractNote}` : ""}`;
  add({
    code: "gaji_pokok",
    kind: "pendapatan",
    label: "Gaji pokok",
    source: wageSource,
    value: Math.round(baseSum),
    taxable: true,
    attendance: false,
    sortOrder: 10,
  });
  add({
    code: "tunjangan_tetap",
    kind: "pendapatan",
    label: "Tunjangan tetap",
    source: wageSource,
    value: Math.round(allowanceSum),
    taxable: true,
    attendance: false,
    sortOrder: 20,
  });

  const grouped = new Map<string, DraftComponent[]>();
  for (const component of inputs.components) {
    const list = grouped.get(component.componentId) ?? [];
    list.push(component);
    grouped.set(component.componentId, list);
  }
  let componentIndex = 0;
  const cappedComponents: string[] = [];
  for (const [componentId, rows] of grouped) {
    const first = rows[0];
    if (!first) continue;
    let value = 0;
    const sources: string[] = [];
    for (const row of rows) {
      const inside = days.filter(
        (day) => day.employed && day.date >= row.from && (row.to === null || day.date <= row.to),
      );
      if (row.calc === "tetap") {
        const share = inside.filter(counts).length;
        const amount = row.amount ?? 0;
        value += (amount * share) / workdays;
        sources.push(
          share === workdays
            ? `${formatRupiah(amount)} per bulan`
            : `${formatRupiah(amount)} per bulan, ${String(share)} dari ${String(workdays)} hari kerja`,
        );
      } else if (row.calc === "per_hadir") {
        const attended = inside.filter((day) => present.has(day.date)).length;
        const amount = row.amount ?? 0;
        value += amount * attended;
        sources.push(`${String(attended)} hari hadir x ${formatRupiah(amount)}`);
      } else {
        const wage = inside
          .filter(counts)
          .reduce((total, day) => total + (day.baseSalary + day.fixedAllowance) / workdays, 0);
        value += (wage * (row.percent ?? 0)) / 100;
        sources.push(`${pct(row.percent ?? 0)} dari upah ${formatRupiah(Math.round(wage))}`);
      }
    }
    const code = `komponen:${componentId}`;
    const potongan = first.kind === "potongan";
    if (potongan) cappedComponents.push(code);
    add({
      code,
      kind: potongan ? "potongan" : "pendapatan",
      label: first.name,
      source: sources.join("; "),
      value: Math.round(value),
      taxable: first.taxable,
      attendance: first.calc === "per_hadir",
      sortOrder: (potongan ? 160 : 30) + componentIndex,
    });
    componentIndex += 1;
  }

  if (inputs.overtime.length > 0) {
    const minutes = inputs.overtime.reduce((total, row) => total + row.paidMinutes, 0);
    const weighted = inputs.overtime.reduce((total, row) => total + row.weightedHours, 0);
    facts.overtimeCount = inputs.overtime.length;
    facts.overtimeMinutes = minutes;
    drafts.push({
      code: "lembur",
      kind: "pendapatan",
      label: "Lembur",
      source: `${String(inputs.overtime.length)} pengajuan, ${minutesLabel(minutes)}, ${num(weighted)} jam tertimbang`,
      value: inputs.overtime.reduce(
        (total, row) => total + Math.round(row.hourlyWage * row.weightedHours),
        0,
      ),
      taxable: true,
      attendance: true,
      sortOrder: 60,
    });
  }

  if (inputs.commissions.length > 0) {
    const total = inputs.commissions.reduce((sum, row) => sum + row.amount, 0);
    const detail = inputs.commissions.map((row) => row.label).join(", ");
    const source = `${String(inputs.commissions.length)} termin komisi ditransfer periode ini: ${detail}`;
    drafts.push({
      code: "komisi",
      kind: "pendapatan",
      label: "Komisi penjualan",
      source: source.length > 300 ? `${source.slice(0, 297)}...` : source,
      value: total,
      taxable: true,
      attendance: false,
      sortOrder: 65,
    });
    drafts.push({
      code: "komisi_ditransfer",
      kind: "potongan",
      label: "Komisi sudah ditransfer",
      source: "Sudah dibayar lewat menu Komisi tim, hanya untuk dasar PPh 21",
      value: total,
      taxable: false,
      attendance: false,
      sortOrder: 190,
    });
  }

  const loanCodes: string[] = [];
  inputs.loans.forEach((loan, index) => {
    const code = `kasbon:${loan.id}`;
    loanCodes.push(code);
    add({
      code,
      kind: "potongan",
      label: `Kasbon ${loan.number}`,
      source: `Cicilan ${formatRupiah(loan.installment)}`,
      value: Math.min(loan.installment, loan.remaining),
      taxable: false,
      attendance: false,
      sortOrder: 180 + index,
    });
  });

  inputs.adjustments.forEach((adjustment, index) => {
    if (adjustment.amount === 0) return;
    drafts.push({
      code: `penyesuaian:${adjustment.periodId}`,
      kind: adjustment.amount > 0 ? "pendapatan" : "potongan",
      label: `Penyesuaian ${adjustment.label}`,
      source: "Koreksi absensi, cuti, atau lembur setelah draf periode itu dibuat",
      value: Math.abs(adjustment.amount),
      taxable: true,
      attendance: false,
      sortOrder: (adjustment.amount > 0 ? 70 : 105) + index,
    });
  });

  if (s.deductAbsent)
    add({
      code: "alpa",
      kind: "potongan",
      label: "Tidak hadir",
      source: `${num(facts.absentDays)} hari tanpa absen dan tanpa izin${forgotAbsent > 0 ? `, ${String(forgotAbsent)} hari lupa absen pulang` : ""}`,
      value: Math.round(absentAmount),
      taxable: true,
      attendance: true,
      sortOrder: 110,
    });
  add({
    code: "izin_tanpa_upah",
    kind: "potongan",
    label: "Izin tanpa upah",
    source: `${num(facts.unpaidLeaveDays)} hari`,
    value: Math.round(unpaidAmount),
    taxable: true,
    attendance: true,
    sortOrder: 120,
  });
  if (halfAmount > 0)
    add({
      code: "setengah_hari",
      kind: "potongan",
      label: "Setengah hari",
      source: `${String(facts.halfDays)} kali terlambat atau pulang awal lebih dari ${minutesLabel(s.halfDayMinutes)}`,
      value: Math.round(halfAmount),
      taxable: true,
      attendance: true,
      sortOrder: 130,
    });
  if (lateAmount > 0)
    add({
      code: "terlambat",
      kind: "potongan",
      label: "Terlambat",
      source:
        s.lateMode === "per_kejadian"
          ? `Terlambat ${String(facts.lateCount)} kali x ${formatRupiah(s.lateAmount)}`
          : `Terlambat ${String(facts.lateCount)} kali, total ${String(facts.lateMinutes)} menit`,
      value: Math.round(lateAmount),
      taxable: true,
      attendance: true,
      sortOrder: 140,
    });
  if (earlyAmount > 0)
    add({
      code: "pulang_awal",
      kind: "potongan",
      label: "Pulang awal",
      source: `Pulang awal ${String(facts.earlyCount)} kali, total ${String(facts.earlyMinutes)} menit`,
      value: Math.round(earlyAmount),
      taxable: true,
      attendance: true,
      sortOrder: 150,
    });

  const capBase = Math.round(baseSum + allowanceSum);
  let room = Math.floor((capBase * s.maxDeductionPercent) / 100);
  for (const code of [...CAPPED, ...cappedComponents, ...loanCodes]) {
    const line = drafts.find((item) => item.code === code);
    if (!line) continue;
    if (line.value > room) {
      line.value = room;
      line.source = `${line.source ?? ""}, dibatasi ${String(s.maxDeductionPercent)}% upah (PP 36/2021)`;
      facts.capped = true;
    }
    room -= line.value;
  }
  inputs.loans.forEach((loan) => {
    const line = drafts.find((item) => item.code === `kasbon:${loan.id}`);
    if (line)
      line.source = `${line.source ?? ""}, sisa ${formatRupiah(loan.remaining - line.value)} setelah bulan ini`;
  });

  if (s.bpjsEnabled && lastEmployed) {
    const last = lastEmployed;
    const extra = inputs.components
      .filter(
        (row) =>
          row.bpjsBase &&
          row.kind === "tambahan" &&
          row.calc === "tetap" &&
          row.from <= last.date &&
          (row.to === null || row.to >= last.date),
      )
      .reduce((total, row) => total + (row.amount ?? 0), 0);
    const base = last.baseSalary + last.fixedAllowance + extra;
    const program = (
      key: BpjsProgram,
      enabled: boolean,
      label: string,
      employee: { code: string; order: number } | null,
      employer: { code: string; order: number; taxable: boolean },
    ) => {
      const rate = rules.bpjs[key];
      if (!enabled || !rate || base <= 0) return;
      const wage = rate.wageCap !== null ? Math.min(base, rate.wageCap) : base;
      const capNote = rate.wageCap !== null && base > rate.wageCap ? ", batas upah" : "";
      if (employee && rate.employeePercent > 0)
        drafts.push({
          code: employee.code,
          kind: "potongan",
          label,
          source: `${pct(rate.employeePercent)} dari ${formatRupiah(wage)}${capNote}`,
          value: Math.round((wage * rate.employeePercent) / 100),
          taxable: false,
          attendance: false,
          sortOrder: employee.order,
        });
      if (rate.employerPercent > 0)
        drafts.push({
          code: employer.code,
          kind: "perusahaan",
          label,
          source: `${pct(rate.employerPercent)} dari ${formatRupiah(wage)}${capNote}`,
          value: Math.round((wage * rate.employerPercent) / 100),
          taxable: employer.taxable,
          attendance: false,
          sortOrder: employer.order,
        });
    };
    program(
      "kesehatan",
      inputs.bpjsKesehatan,
      "BPJS Kesehatan",
      { code: "bpjs_kesehatan", order: 170 },
      { code: "bpjs_kesehatan_perusahaan", order: 200, taxable: true },
    );
    program(
      "jht",
      inputs.bpjsJht,
      "Jaminan Hari Tua",
      { code: "bpjs_jht", order: 171 },
      { code: "bpjs_jht_perusahaan", order: 201, taxable: false },
    );
    program(
      "jp",
      inputs.bpjsJp,
      "Jaminan Pensiun",
      { code: "bpjs_jp", order: 172 },
      { code: "bpjs_jp_perusahaan", order: 202, taxable: false },
    );
    program("jkk", inputs.bpjsJkkJkm, "Jaminan Kecelakaan Kerja", null, {
      code: "bpjs_jkk",
      order: 203,
      taxable: true,
    });
    program("jkm", inputs.bpjsJkkJkm, "Jaminan Kematian", null, {
      code: "bpjs_jkm",
      order: 204,
      taxable: true,
    });
  }

  const lines: DraftLine[] = drafts.map(({ value, ...line }) => ({
    ...line,
    amount: value,
    autoAmount: value,
    note: null,
  }));
  const byCode = new Map(lines.map((line) => [line.code, line]));
  const taxEdits = new Map<string, LineEdit>();
  for (const edit of edits) {
    if (edit.code === "pph21" || edit.code === "pph21_kembali") {
      taxEdits.set(edit.code, edit);
      continue;
    }
    const existing = byCode.get(edit.code);
    if (existing && !edit.manual) {
      existing.amount = edit.amount;
      existing.note = edit.note;
      continue;
    }
    const line: DraftLine = {
      code: edit.code,
      kind: edit.kind,
      label: edit.label,
      source: edit.manual ? null : "Tidak ada lagi di hitungan sistem",
      amount: edit.amount,
      autoAmount: edit.manual ? null : 0,
      note: edit.note,
      taxable: edit.taxable,
      attendance: false,
      sortOrder: edit.kind === "pendapatan" ? 80 : edit.kind === "potongan" ? 185 : 210,
    };
    lines.push(line);
    byCode.set(line.code, line);
  }

  const amountOf = (code: string) => byCode.get(code)?.amount ?? 0;
  const taxGross = Math.max(
    0,
    lines.reduce((total, line) => {
      if (!line.taxable) return total;
      return line.kind === "potongan" ? total - line.amount : total + line.amount;
    }, 0),
  );
  const taxPension = amountOf("bpjs_jht") + amountOf("bpjs_jp");
  const warnings: string[] = [];
  let pph = 0;
  let refund = 0;
  let taxSource: string | null = null;
  const employed = lastEmployed !== null;
  if (s.pph21Enabled && inputs.pph21 && employed) {
    const end = days.at(-1)?.date ?? inputs.today;
    const left =
      (inputs.exitOn !== null && inputs.exitOn <= end) ||
      (lastEmployed !== null && lastEmployed.date < end);
    const daily = DAILY_STATUSES.includes(inputs.employmentStatus);
    const average = taxGross / Math.max(facts.presentDays, 1);
    if (daily && average <= s.dailyFreeMax) {
      facts.method = "harian";
      taxSource = `Rata-rata ${formatRupiah(Math.round(average))} sehari, di bawah batas bebas pajak harian`;
    } else if (daily && average <= s.dailyMax) {
      facts.method = "harian";
      pph = Math.floor((taxGross * s.dailyRate) / 100);
      taxSource = `Tarif harian ${pct(s.dailyRate)} dari ${formatRupiah(taxGross)}`;
    } else if (!daily && (rules.month === 12 || left)) {
      facts.method = "tahunan";
      const months = inputs.ytd.months + 1;
      const bruto = inputs.ytd.taxGross + taxGross;
      const jobCost = Math.min(
        Math.floor((bruto * s.jobCostPercent) / 100),
        Math.round((s.jobCostAnnualMax * months) / 12),
      );
      const pension = inputs.ytd.taxPension + taxPension;
      const neto = bruto - jobCost - pension;
      const pkp = Math.floor(Math.max(0, neto - inputs.ptkpAnnual) / 1000) * 1000;
      const annual = progressiveTax(rules.brackets, pkp);
      const due = annual - inputs.ytd.pph21;
      if (due >= 0) pph = due;
      else refund = -due;
      taxSource = `Setahun ${String(months)} bulan: bruto ${formatRupiah(bruto)}, PKP ${formatRupiah(pkp)}, PPh ${formatRupiah(annual)}, sudah dipotong ${formatRupiah(inputs.ytd.pph21)}`;
    } else {
      facts.method = "ter";
      const rate = terRate(rules.brackets, inputs.terCategory, taxGross);
      if (rate === null) {
        warnings.push(
          `Tabel TER kategori ${inputs.terCategory} belum mencakup ${formatRupiah(taxGross)}.`,
        );
        taxSource = `TER kategori ${inputs.terCategory} belum lengkap`;
      } else {
        pph = Math.floor((taxGross * rate) / 100);
        taxSource = `TER ${inputs.terCategory} ${pct(rate)} dari ${formatRupiah(taxGross)}`;
      }
    }
  }
  const pushTax = (
    code: string,
    kind: PayrollLineKind,
    label: string,
    value: number,
    order: number,
  ) => {
    const edit = taxEdits.get(code);
    if (value <= 0 && !edit) return;
    lines.push({
      code,
      kind,
      label,
      source: taxSource,
      amount: edit ? edit.amount : value,
      autoAmount: value,
      note: edit ? edit.note : null,
      taxable: false,
      attendance: false,
      sortOrder: order,
    });
  };
  pushTax("pph21", "potongan", "PPh 21", pph, 199);
  pushTax("pph21_kembali", "pendapatan", "Kelebihan PPh 21", refund, 90);

  lines.sort(
    (left, right) => left.sortOrder - right.sortOrder || left.code.localeCompare(right.code),
  );
  const sum = (kind: PayrollLineKind) =>
    lines.filter((line) => line.kind === kind).reduce((total, line) => total + line.amount, 0);
  const gross = sum("pendapatan");
  const deductions = sum("potongan");
  const net = gross - deductions;
  if (net < 0) warnings.push("Potongan lebih besar dari pendapatan.");
  if (!inputs.bank) warnings.push("Rekening belum diisi.");
  const finalOf = (code: string) => lines.find((line) => line.code === code)?.amount ?? 0;
  return {
    lines,
    gross,
    deductions,
    net,
    employerContributions: sum("perusahaan"),
    taxGross,
    taxPension,
    pph21: finalOf("pph21") - finalOf("pph21_kembali"),
    facts,
    warnings,
  };
}
