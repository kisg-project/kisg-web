import { DetailRows, DetailSection } from "@/components/shared/detail-card";
import { siteConfig } from "@/config/site";
import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { formatDateTimeWIB } from "@/lib/format";
import { contractSummaryRows } from "../contract-pdf";
import type { Contract } from "../queries";
import type { ContractStamp } from "../types";
import { contractValues, fillPlaceholders } from "../utils";

function stampText(stamp: ContractStamp | null): string {
  if (!stamp) return "Belum";
  const role = isAppRole(stamp.signerRole) ? ROLE_LABELS[stamp.signerRole] : stamp.signerRole;
  return `${stamp.signerName}, ${role}, ${formatDateTimeWIB(stamp.signedAt)}`;
}

export function ContractDetail({
  contract,
  showNotes,
}: {
  contract: Contract;
  showNotes: boolean;
}) {
  const values = contractValues({
    fullName: contract.fullName,
    nip: contract.nip,
    positionName: contract.positionName,
    workLocation: contract.workLocation,
    startsOn: contract.startsOn,
    endsOn: contract.endsOn,
    baseSalary: contract.baseSalary,
    allowance: contract.allowance,
    company: siteConfig.legalName,
  });
  const clauses = [
    ...contract.clauses,
    ...(contract.extraTerms ? [{ title: "Ketentuan tambahan", body: contract.extraTerms }] : []),
  ];
  return (
    <>
      {contract.employeeNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Catatan karyawan: {contract.employeeNote}
        </p>
      ) : null}
      {contract.decisionNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Catatan penyetuju: {contract.decisionNote}
        </p>
      ) : null}
      {contract.status === "dibatalkan" && contract.cancelNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Dibatalkan: {contract.cancelNote}</p>
      ) : null}
      <DetailSection title="Ringkasan">
        <DetailRows rows={contractSummaryRows(contract)} />
      </DetailSection>
      <DetailSection title="Tanda tangan">
        <DetailRows
          rows={[
            ["Perusahaan", stampText(contract.companyStamp)],
            ["Karyawan", stampText(contract.employeeStamp)],
            ...(contract.meteraiSerial
              ? [["Nomor seri meterai", contract.meteraiSerial] as const]
              : []),
          ]}
        />
      </DetailSection>
      {showNotes && contract.note ? (
        <DetailSection title="Catatan internal">
          <p className="text-sm whitespace-pre-line">{contract.note}</p>
        </DetailSection>
      ) : null}
      <DetailSection title={contract.title}>
        <ol aria-label={`Pasal kontrak ${contract.number}`} className="grid gap-3 text-sm">
          {clauses.map((clause, index) => (
            <li key={`${String(index)}-${clause.title}`} className="grid gap-1">
              <span className="font-semibold">
                Pasal {index + 1}. {fillPlaceholders(clause.title, values)}
              </span>
              <span className="whitespace-pre-line text-muted-foreground">
                {fillPlaceholders(clause.body, values)}
              </span>
            </li>
          ))}
        </ol>
      </DetailSection>
    </>
  );
}
