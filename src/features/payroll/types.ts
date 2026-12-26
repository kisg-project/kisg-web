import type { EmploymentStatus } from "@/config/hr";
import type {
  BpjsProgram,
  EmployeeLoanStatus,
  PayrollCalc,
  PayrollComponentKind,
  PayrollLateMode,
  PayrollLineKind,
  PayrollPeriodStatus,
  Pph21Scheme,
  PtkpStatus,
  TerCategory,
} from "@/config/payroll";
import type { DraftFacts } from "./engine";

export type PayrollSettings = {
  periodStartDay: number;
  payDay: number;
  payNextMonth: boolean;
  deductLate: boolean;
  lateMode: PayrollLateMode;
  lateAmount: number;
  deductEarlyLeave: boolean;
  halfDayMinutes: number;
  deductAbsent: boolean;
  forgotClockOutPresent: boolean;
  maxDeductionPercent: number;
  lateReminderCount: number;
  bpjsEnabled: boolean;
  pph21Enabled: boolean;
  jobCostPercent: number;
  jobCostAnnualMax: number;
  dailyFreeMax: number;
  dailyRate: number;
  dailyMax: number;
};

export type PayrollComponent = {
  id: string;
  systemKey: string | null;
  name: string;
  kind: PayrollComponentKind;
  calc: PayrollCalc;
  defaultAmount: number;
  defaultPercent: number | null;
  taxable: boolean;
  bpjsBase: boolean;
  overtimeBase: boolean;
};

export type EmployeeComponent = {
  id: string;
  componentId: string;
  name: string;
  kind: PayrollComponentKind;
  calc: PayrollCalc;
  amount: number | null;
  percent: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
};

export type EmployeePayrollSettings = {
  ptkpStatus: PtkpStatus;
  pph21: boolean;
  bpjsKesehatan: boolean;
  bpjsJht: boolean;
  bpjsJp: boolean;
  bpjsJkkJkm: boolean;
  saved: boolean;
};

export type PayrollEmployee = {
  userId: string;
  fullName: string;
  nip: string;
  employmentStatus: EmploymentStatus;
  contract: {
    number: string;
    baseSalary: number;
    fixedAllowance: number;
    startsOn: string;
    endsOn: string | null;
  } | null;
  bank: { name: string; accountNumber: string; accountName: string } | null;
  hasNpwp: boolean;
  settings: EmployeePayrollSettings;
  components: EmployeeComponent[];
  history: EmployeeComponent[];
};

export type BpjsRate = {
  id: string;
  program: BpjsProgram;
  employerPercent: number;
  employeePercent: number;
  wageCap: number | null;
  effectiveFrom: string;
  note: string | null;
};

export type Ptkp = { status: PtkpStatus; annualAmount: number; category: TerCategory };

export type Pph21Bracket = {
  id: string;
  scheme: Pph21Scheme;
  lowerBound: number;
  upperBound: number | null;
  rate: number;
};

export type PayrollLine = {
  code: string;
  kind: PayrollLineKind;
  label: string;
  source: string | null;
  amount: number;
  autoAmount: number | null;
  note: string | null;
  taxable: boolean;
};

export type PayrollSlip = {
  id: string;
  userId: string;
  fullName: string;
  nip: string;
  positionName: string | null;
  ptkpStatus: string;
  terCategory: TerCategory;
  bank: { name: string; accountNumber: string; accountName: string } | null;
  gross: number;
  deductions: number;
  net: number;
  employerContributions: number;
  taxGross: number;
  pph21: number;
  warnings: string[];
  facts: DraftFacts | null;
  lines: PayrollLine[];
};

export type PayrollPeriod = {
  id: string;
  year: number;
  month: number;
  title: string;
  startsOn: string;
  endsOn: string;
  payOn: string;
  status: PayrollPeriodStatus;
  calculatedAt: string;
};

export type PayrollPeriodOption = {
  year: number;
  month: number;
  title: string;
  startsOn: string;
  endsOn: string;
  payOn: string;
};

export type PayrollDrafts = {
  periods: PayrollPeriod[];
  selected: (PayrollPeriod & { slips: PayrollSlip[]; editable: boolean; latest: boolean }) | null;
  options: PayrollPeriodOption[];
};

export type PayrollSetup = {
  today: string;
  settings: PayrollSettings;
  components: PayrollComponent[];
  employees: PayrollEmployee[];
  bpjsRates: BpjsRate[];
  ptkp: Ptkp[];
  brackets: Pph21Bracket[];
};

export type PayrollLoanDeduction = { periodTitle: string; amount: number };

export type PayrollLoan = {
  id: string;
  number: string;
  userId: string;
  fullName: string;
  amount: number;
  installment: number;
  startMonth: string;
  purpose: string;
  status: EmployeeLoanStatus;
  deducted: number;
  remaining: number;
  deductions: PayrollLoanDeduction[];
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  closedAt: string | null;
  closeNote: string | null;
};

export type PayrollLoans = {
  loans: PayrollLoan[];
  months: { value: string; label: string }[];
};
