import { needsAttention, type CertificateStatus } from "@/config/certificates";
import type { ComplianceEmployee, ComplianceRow } from "./types";

const RANK: Record<CertificateStatus, number> = {
  belum_ada: 0,
  habis: 1,
  segera_habis: 2,
  berlaku: 3,
};

export function groupCompliance(rows: readonly ComplianceRow[]): ComplianceEmployee[] {
  const byUser = new Map<string, ComplianceEmployee>();
  for (const row of rows) {
    const employee = byUser.get(row.userId) ?? {
      userId: row.userId,
      fullName: row.fullName,
      nip: row.nip,
      items: [],
    };
    employee.items.push({
      typeId: row.typeId,
      typeName: row.typeName,
      documentId: row.documentId,
      expiresOn: row.expiresOn,
      status: row.status,
    });
    byUser.set(row.userId, employee);
  }
  return [...byUser.values()].map((employee) => ({
    ...employee,
    items: employee.items.toSorted(
      (a, b) => RANK[a.status] - RANK[b.status] || a.typeName.localeCompare(b.typeName, "id"),
    ),
  }));
}

export function worstStatus(employee: ComplianceEmployee): CertificateStatus {
  return employee.items.reduce<CertificateStatus>(
    (worst, item) => (RANK[item.status] < RANK[worst] ? item.status : worst),
    "berlaku",
  );
}

export function attentionCount(employee: ComplianceEmployee): number {
  return employee.items.filter((item) => needsAttention(item.status)).length;
}

export function validityLabel(months: number | null): string {
  if (!months) return "Tanpa masa berlaku";
  if (months % 12 === 0) return `Berlaku ${String(months / 12)} tahun`;
  return `Berlaku ${String(months)} bulan`;
}

export function parseMonths(value: string): number | null {
  const text = value.trim();
  return text === "" ? null : Number(text);
}
