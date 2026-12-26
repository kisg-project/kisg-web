import type { EmploymentStatus } from "@/config/hr";
import type {
  BpjsProgram,
  PayrollCalc,
  PayrollComponentKind,
  PayrollLateMode,
  Pph21Scheme,
  PtkpStatus,
  TerCategory,
} from "@/config/payroll";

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

export type PayrollSetup = {
  today: string;
  settings: PayrollSettings;
  components: PayrollComponent[];
  employees: PayrollEmployee[];
  bpjsRates: BpjsRate[];
  ptkp: Ptkp[];
  brackets: Pph21Bracket[];
};
