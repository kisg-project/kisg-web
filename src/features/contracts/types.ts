import type { ContractStatus } from "@/config/contracts";
import type { EmploymentStatus } from "@/config/hr";

export interface ContractClause {
  title: string;
  body: string;
}

export interface ContractStamp {
  signerName: string;
  signerRole: string;
  signedAt: string;
  verifyCode: string;
}

export interface ContractDocument {
  id: string;
  number: string;
  status: ContractStatus;
  fullName: string;
  nip: string | null;
  birthPlace: string | null;
  birthDate: string | null;
  address: string | null;
  employmentStatus: EmploymentStatus;
  positionName: string;
  workLocation: string | null;
  startsOn: string;
  endsOn: string | null;
  baseSalary: number;
  allowance: number;
  title: string;
  clauses: ContractClause[];
  extraTerms: string | null;
  companyStamp: ContractStamp | null;
  employeeStamp: ContractStamp | null;
  meteraiSerial: string | null;
}
