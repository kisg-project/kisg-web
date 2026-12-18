import { ExceptionDecision } from "@/features/attendance";
import { EMPLOYMENT_STATUS_LABEL } from "@/config/hr";
import { formatRupiah } from "@/lib/format";
import type { Contract } from "../queries";
import { contractMeta } from "../utils";

function ContractSummary({ contract }: { contract: Contract }) {
  return (
    <>
      <span className="font-semibold">
        {contract.title} {contract.number}
      </span>
      <span>
        {contract.fullName}, {contract.positionName},{" "}
        {EMPLOYMENT_STATUS_LABEL[contract.employmentStatus].toLowerCase()}
      </span>
      <span>{contractMeta(contract)}</span>
      <span className="tabular-nums">
        Gaji {formatRupiah(contract.baseSalary)}
        {contract.allowance ? `, tunjangan ${formatRupiah(contract.allowance)}` : ""}
      </span>
      {contract.submittedByName ? <span>Diajukan {contract.submittedByName}</span> : null}
    </>
  );
}

export function ContractApprovalCard({
  contract,
  fingerprint,
  face,
  context,
}: {
  contract: Contract;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Kontrak kerja ${contract.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <ContractSummary contract={contract} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={contract.id}
        docType="kontrak_kerja"
        fingerprint={fingerprint}
        face={face}
        summary={<ContractSummary contract={contract} />}
      />
    </li>
  );
}
