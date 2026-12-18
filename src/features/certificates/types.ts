import type { CertificateStatus } from "@/config/certificates";

export interface CertificateType {
  id: string;
  name: string;
  issuer: string | null;
  validMonths: number | null;
  description: string | null;
  positionIds: string[];
}

export interface CertificatePosition {
  id: string;
  title: string;
  department: string;
  typeIds: string[];
}

export interface ComplianceRow {
  userId: string;
  fullName: string;
  nip: string;
  typeId: string;
  typeName: string;
  documentId: string | null;
  expiresOn: string | null;
  status: CertificateStatus;
}

export interface ComplianceItem {
  typeId: string;
  typeName: string;
  documentId: string | null;
  expiresOn: string | null;
  status: CertificateStatus;
}

export interface ComplianceEmployee {
  userId: string;
  fullName: string;
  nip: string;
  items: ComplianceItem[];
}

export interface CertificateBoard {
  canManage: boolean;
  types: CertificateType[];
  positions: CertificatePosition[];
  employees: ComplianceEmployee[];
}
