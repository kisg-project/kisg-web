import { DetailRows, DetailSection } from "@/components/shared/detail-card";
import { CHANGE_KIND_LABEL, CHANGE_STATUS_LABEL } from "@/config/employment-changes";
import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { EmploymentChange } from "../types";
import { changeRows, salaryDelta } from "../utils";

export function ChangeTable({ change }: { change: EmploymentChange }) {
  const delta = change.changeSalary
    ? salaryDelta(change.fromBaseSalary, change.toBaseSalary)
    : null;
  return (
    <div className="overflow-x-auto rounded-lg border border-(--line-strong)">
      <table className="w-full min-w-[18rem] text-sm">
        <caption className="sr-only">Perubahan {change.number}</caption>
        <thead className="bg-(--band-soft) text-xs">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-semibold">
              Perubahan
            </th>
            <th scope="col" className="px-3 py-2 text-left font-semibold">
              Semula
            </th>
            <th scope="col" className="px-3 py-2 text-left font-semibold">
              Menjadi
            </th>
          </tr>
        </thead>
        <tbody>
          {changeRows(change).map((row) => (
            <tr key={row.label} className="border-t border-(--line-strong) align-top">
              <th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">
                {row.label}
              </th>
              <td className="px-3 py-2 [overflow-wrap:anywhere] tabular-nums">{row.from}</td>
              <td className="px-3 py-2 font-medium [overflow-wrap:anywhere] tabular-nums">
                {row.to}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {delta ? (
        <p className="border-t border-(--line-strong) px-3 py-2 text-xs text-muted-foreground">
          Gaji pokok {delta}
        </p>
      ) : null}
    </div>
  );
}

export function ChangeDetail({
  change,
  showNotes,
}: {
  change: EmploymentChange;
  showNotes: boolean;
}) {
  const stamp = change.companyStamp;
  const role = stamp
    ? isAppRole(stamp.signerRole)
      ? ROLE_LABELS[stamp.signerRole]
      : stamp.signerRole
    : null;
  return (
    <>
      {change.decisionNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Catatan penyetuju: {change.decisionNote}
        </p>
      ) : null}
      {change.status === "dibatalkan" && change.cancelNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Dibatalkan: {change.cancelNote}</p>
      ) : null}
      <DetailSection title="Ringkasan">
        <DetailRows
          rows={[
            ["Nomor", change.number],
            ["Jenis", CHANGE_KIND_LABEL[change.kind]],
            ["Status", CHANGE_STATUS_LABEL[change.status]],
            ["Berlaku mulai", formatDateWIB(change.effectiveOn)],
            ...(change.submittedByName ? [["Diajukan", change.submittedByName] as const] : []),
            [
              "Disetujui",
              stamp && role
                ? `${stamp.signerName}, ${role}, ${formatDateTimeWIB(stamp.signedAt)}`
                : "Belum",
            ],
          ]}
        />
      </DetailSection>
      <DetailSection title="Perubahan">
        <ChangeTable change={change} />
      </DetailSection>
      <DetailSection title="Alasan">
        <p className="text-sm whitespace-pre-line">{change.reason}</p>
      </DetailSection>
      {showNotes && change.note ? (
        <DetailSection title="Catatan internal">
          <p className="text-sm whitespace-pre-line">{change.note}</p>
        </DetailSection>
      ) : null}
    </>
  );
}
