import {
  DOCUMENT_EXPIRY_WARNING_DAYS,
  EMPLOYEE_DOCUMENT_LABEL,
  type EmployeeDocumentKind,
} from "@/config/hr";

export function documentLabel(document: {
  kind: EmployeeDocumentKind;
  note: string | null;
  certificateTypeName?: string | null;
}): string {
  if (document.kind === "sertifikat" && document.certificateTypeName) {
    return document.certificateTypeName;
  }
  return document.kind === "lainnya" && document.note
    ? document.note
    : EMPLOYEE_DOCUMENT_LABEL[document.kind];
}

export type ExpiryState = "aman" | "segera" | "lewat";

export function expiryState(expiresOn: string | null, today: string): ExpiryState | null {
  if (!expiresOn) return null;
  if (expiresOn < today) return "lewat";
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + DOCUMENT_EXPIRY_WARNING_DAYS);
  return expiresOn <= limit.toISOString().slice(0, 10) ? "segera" : "aman";
}
