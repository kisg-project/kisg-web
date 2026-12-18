import {
  CHANGE_KIND_LABEL,
  CHANGE_OPEN_STATUSES,
  type ChangeStatus,
} from "@/config/employment-changes";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import type { EmploymentChange } from "./types";

export const isOpenChange = (status: ChangeStatus) => CHANGE_OPEN_STATUSES.includes(status);

export interface ChangeRow {
  label: string;
  from: string;
  to: string;
}

const orDash = (value: string | null) => value ?? "-";
const money = (value: number | null) => (value === null ? "-" : formatRupiah(value));

export function changeRows(change: EmploymentChange): ChangeRow[] {
  return [
    ...(change.changePosition
      ? [{ label: "Jabatan", from: orDash(change.fromPosition), to: orDash(change.toPosition) }]
      : []),
    ...(change.changeLocation
      ? [
          {
            label: "Lokasi kerja",
            from: orDash(change.fromLocation),
            to: orDash(change.toLocation),
          },
        ]
      : []),
    ...(change.changeManager
      ? [
          {
            label: "Atasan langsung",
            from: orDash(change.fromManager),
            to: orDash(change.toManager),
          },
        ]
      : []),
    ...(change.changeSalary
      ? [
          {
            label: "Gaji pokok",
            from: money(change.fromBaseSalary),
            to: money(change.toBaseSalary),
          },
          {
            label: "Tunjangan tetap",
            from: money(change.fromAllowance),
            to: money(change.toAllowance),
          },
        ]
      : []),
  ];
}

export function changeMeta(change: {
  number: string;
  kind: EmploymentChange["kind"];
  effectiveOn: string;
}): string {
  return `${change.number}, ${CHANGE_KIND_LABEL[change.kind]}, berlaku ${formatDateWIB(change.effectiveOn)}`;
}

export function salaryDelta(from: number | null, to: number | null): string | null {
  if (from === null || to === null || from === 0) return null;
  const percent = ((to - from) / from) * 100;
  const rounded = Math.round(percent * 10) / 10;
  if (rounded === 0) return null;
  return `${rounded > 0 ? "naik" : "turun"} ${String(Math.abs(rounded)).replace(".", ",")}%`;
}

export function changeTitle(change: Pick<EmploymentChange, "kind">): string {
  return `Surat Keputusan ${CHANGE_KIND_LABEL[change.kind]}`;
}
