import {
  CONTRACT_MANAGE_ROLES,
  CONTRACT_MAX_MONTHS,
  CONTRACT_OPEN_STATUSES,
  CONTRACT_READ_ROLES,
  CONTRACT_TEMPLATE_ROLES,
  type ContractPlaceholder,
  type ContractStatus,
} from "@/config/contracts";
import { EMPLOYMENT_STATUS_LABEL, type EmploymentStatus } from "@/config/hr";
import type { AppRole } from "@/config/roles";
import { formatDateWIB, formatRupiah } from "@/lib/format";

function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

export function contractTooLong(
  status: EmploymentStatus,
  startsOn: string,
  endsOn: string,
): string | null {
  const months = CONTRACT_MAX_MONTHS[status];
  if (!months || endsOn < addMonths(startsOn, months)) return null;
  if (status === "kontrak") return "Kontrak waktu tertentu paling lama 5 tahun.";
  if (status === "percobaan") return "Masa percobaan paling lama 3 bulan.";
  return "Pemagangan paling lama 1 tahun.";
}

export type ContractValues = Record<ContractPlaceholder, string>;

export function contractValues(input: {
  fullName: string;
  nip: string | null;
  positionName: string;
  workLocation: string | null;
  startsOn: string;
  endsOn: string | null;
  baseSalary: number;
  allowance: number;
  company: string;
}): ContractValues {
  return {
    nama: input.fullName,
    nip: input.nip ?? "-",
    jabatan: input.positionName,
    lokasi: input.workLocation ?? "sesuai penugasan perusahaan",
    mulai: formatDateWIB(input.startsOn),
    berakhir: input.endsOn ? formatDateWIB(input.endsOn) : "waktu yang ditentukan kemudian",
    gaji: formatRupiah(input.baseSalary),
    tunjangan: formatRupiah(input.allowance),
    perusahaan: input.company,
  };
}

export function fillPlaceholders(text: string, values: ContractValues): string {
  return text.replace(/\{([a-z]+)\}/g, (match, key: string) =>
    key in values ? values[key as ContractPlaceholder] : match,
  );
}

export function unknownPlaceholders(text: string, known: readonly string[]): string[] {
  const found = [...text.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1] ?? "");
  return [...new Set(found.filter((key) => !known.includes(key)))];
}

export interface Viewer {
  id: string;
  roles: readonly AppRole[];
}

const hasAny = (roles: readonly AppRole[], allowed: readonly AppRole[]) =>
  roles.some((role) => allowed.includes(role));

export const managesContracts = (roles: readonly AppRole[]) => hasAny(roles, CONTRACT_MANAGE_ROLES);
export const editsContractTemplates = (roles: readonly AppRole[]) =>
  hasAny(roles, CONTRACT_TEMPLATE_ROLES);
export const readsContracts = (roles: readonly AppRole[]) => hasAny(roles, CONTRACT_READ_ROLES);

export const isOpenContract = (status: ContractStatus) => CONTRACT_OPEN_STATUSES.includes(status);

export function contractEnded(
  contract: { status: ContractStatus; endsOn: string | null },
  today: string,
) {
  return contract.status === "berlaku" && contract.endsOn !== null && contract.endsOn < today;
}

export function contractMeta(contract: {
  number: string;
  employmentStatus: EmploymentStatus;
  startsOn: string;
  endsOn: string | null;
}): string {
  const range = contract.endsOn
    ? `${formatDateWIB(contract.startsOn)} sampai ${formatDateWIB(contract.endsOn)}`
    : `Mulai ${formatDateWIB(contract.startsOn)}`;
  return `${contract.number}, ${EMPLOYMENT_STATUS_LABEL[contract.employmentStatus]}, ${range}`;
}
