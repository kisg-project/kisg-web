import { File02Icon } from "@hugeicons/core-free-icons";
import { DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { isAppRole, ROLE_LABELS } from "@/config/roles";
import { WARNING_LEVEL_LABEL } from "@/config/warnings";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { WarningLetter, WarningStamp } from "../types";
import { evidenceLabel, fileSizeLabel, warningStatusLabel } from "../utils";

export const EVIDENCE_PATH = "/portal/surat-peringatan/bukti";

function signed(stamp: WarningStamp | null): string {
  if (!stamp) return "Belum";
  const role = isAppRole(stamp.signerRole) ? ROLE_LABELS[stamp.signerRole] : stamp.signerRole;
  return `${stamp.signerName}, ${role}, ${formatDateTimeWIB(stamp.signedAt)}`;
}

function receipt(letter: WarningLetter): string {
  if (letter.employeeStamp) return formatDateTimeWIB(letter.employeeStamp.signedAt);
  if (letter.refusedAt)
    return `Menolak menandatangani, dicatat ${formatDateTimeWIB(letter.refusedAt)}`;
  return letter.status === "terbit" ? "Belum ditandatangani" : "-";
}

export function EvidenceList({ letter }: { letter: WarningLetter }) {
  if (letter.evidence.length === 0) {
    return <p className="text-sm text-muted-foreground">Tanpa bukti terlampir.</p>;
  }
  return (
    <ul aria-label={`Bukti ${letter.number}`} className="grid gap-1.5">
      {letter.evidence.map((item, index) => (
        <li key={item.id}>
          <a
            href={`${EVIDENCE_PATH}?bukti=${item.id}`}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--line-strong) px-3 text-sm font-medium hover:bg-(--band-soft)"
          >
            <Icon icon={File02Icon} size={16} />
            {evidenceLabel(item.mime, index)}
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {fileSizeLabel(item.size)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function WarningDetail({
  letter,
  today,
  showInternal,
}: {
  letter: WarningLetter;
  today: string;
  showInternal: boolean;
}) {
  return (
    <>
      {letter.decisionNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Catatan penyetuju: {letter.decisionNote}
        </p>
      ) : null}
      {letter.status === "dibatalkan" && letter.cancelNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Dibatalkan: {letter.cancelNote}</p>
      ) : null}
      {letter.status === "dicabut" && letter.revokeNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Dicabut: {letter.revokeNote}</p>
      ) : null}
      <DetailSection title="Ringkasan">
        <DetailRows
          rows={[
            ["Nomor", letter.number],
            ["Tingkat", WARNING_LEVEL_LABEL[letter.level]],
            ["Status", warningStatusLabel(letter, today)],
            ["Karyawan", letter.nip ? `${letter.fullName}, ${letter.nip}` : letter.fullName],
            ...(letter.position ? [["Jabatan", letter.position] as const] : []),
            ["Tanggal kejadian", formatDateWIB(letter.incidentOn)],
            [
              "Masa berlaku",
              letter.issuedOn && letter.validUntil
                ? `${formatDateWIB(letter.issuedOn)} sampai ${formatDateWIB(letter.validUntil)}`
                : `${String(letter.validMonths)} bulan sejak terbit`,
            ],
            ...(letter.createdByName ? [["Dibuat", letter.createdByName] as const] : []),
            ["Disetujui", signed(letter.companyStamp)],
            ["Tanda terima", receipt(letter)],
          ]}
        />
      </DetailSection>
      <DetailSection title="Pelanggaran">
        <p className="text-sm whitespace-pre-line">{letter.violation}</p>
      </DetailSection>
      <DetailSection title="Kronologi">
        <p className="text-sm whitespace-pre-line">{letter.chronology}</p>
      </DetailSection>
      <DetailSection title="Bukti">
        <EvidenceList letter={letter} />
      </DetailSection>
      {letter.employeeResponse ? (
        <DetailSection title="Tanggapan karyawan">
          <p className="text-sm whitespace-pre-line">{letter.employeeResponse}</p>
        </DetailSection>
      ) : null}
      {showInternal && letter.refusedNote ? (
        <DetailSection title="Catatan penolakan tanda tangan">
          <p className="text-sm whitespace-pre-line">{letter.refusedNote}</p>
        </DetailSection>
      ) : null}
    </>
  );
}
