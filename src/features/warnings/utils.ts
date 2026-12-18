import {
  WARNING_LEVEL_LABEL,
  WARNING_LEVEL_TITLE,
  WARNING_OPEN_STATUSES,
  WARNING_STATUS_LABEL,
  type WarningStatus,
} from "@/config/warnings";
import { formatDateWIB } from "@/lib/format";
import type { WarningLetter } from "./types";

export const isOpenWarning = (status: WarningStatus) => WARNING_OPEN_STATUSES.includes(status);

export function isActiveWarning(
  letter: Pick<WarningLetter, "status" | "validUntil">,
  today: string,
): boolean {
  return letter.status === "terbit" && letter.validUntil !== null && letter.validUntil >= today;
}

export function isExpiredWarning(
  letter: Pick<WarningLetter, "status" | "validUntil">,
  today: string,
): boolean {
  return letter.status === "terbit" && letter.validUntil !== null && letter.validUntil < today;
}

export function warningStatusLabel(
  letter: Pick<WarningLetter, "status" | "validUntil" | "acknowledgedAt" | "refusedAt">,
  today: string,
): string {
  if (isExpiredWarning(letter, today)) return "Berakhir";
  if (letter.status === "terbit" && !letter.acknowledgedAt) {
    return letter.refusedAt ? "Ditolak ditandatangani" : "Menunggu tanda terima";
  }
  if (letter.status === "terbit") return "Aktif";
  return WARNING_STATUS_LABEL[letter.status];
}

export function warningTitle(letter: Pick<WarningLetter, "level">): string {
  return WARNING_LEVEL_TITLE[letter.level];
}

export function warningMeta(
  letter: Pick<WarningLetter, "number" | "level" | "issuedOn" | "validUntil" | "incidentOn">,
): string {
  const label = `${letter.number}, ${WARNING_LEVEL_LABEL[letter.level]}`;
  if (letter.issuedOn && letter.validUntil) {
    return `${label}, berlaku ${formatDateWIB(letter.issuedOn)} sampai ${formatDateWIB(letter.validUntil)}`;
  }
  return `${label}, kejadian ${formatDateWIB(letter.incidentOn)}`;
}

export function fileSizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function evidenceLabel(mime: string, index: number): string {
  return `${mime === "application/pdf" ? "PDF" : "Foto"} bukti ${String(index + 1)}`;
}
