import "server-only";
import { isCertificateStatus, type CertificateStatus } from "@/config/certificates";
import {
  EMPLOYEE_DOCUMENT_TYPES,
  HR_ROLES,
  SENSITIVE_ROLES,
  type EducationLevel,
  type EmployeeDocumentKind,
  type EmployeeDocumentType,
  type EmploymentStatus,
  type FamilyRelation,
  type Gender,
  type MaritalStatus,
} from "@/config/hr";
import type { AppRole } from "@/config/roles";
import { getOrgChart } from "@/features/organization/server";
import { avatarUrl } from "@/features/users";
import { env } from "@/env";
import { qrSvg } from "@/lib/qr/svg";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cardVerificationSchema } from "./schemas";

export interface EmployeeEmployment {
  nip: string;
  status: EmploymentStatus;
  joinedOn: string;
  endsOn: string | null;
  workLocationId: string | null;
  workLocationName: string | null;
  managerId: string | null;
  managerName: string | null;
}

export interface EmployeePersonal {
  birthPlace: string | null;
  birthDate: string | null;
  gender: Gender | null;
  maritalStatus: MaritalStatus | null;
  address: string | null;
  domicileAddress: string | null;
  emergencyName: string | null;
  emergencyRelation: string | null;
  emergencyPhone: string | null;
  educationLevel: EducationLevel | null;
  educationInstitution: string | null;
  educationMajor: string | null;
  graduationYear: number | null;
}

export interface EmployeeFamilyMember {
  id: string;
  fullName: string;
  relation: FamilyRelation;
  birthDate: string | null;
  isDependent: boolean;
}

export interface EmployeeSensitive {
  nik: string | null;
  npwp: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  bpjsKesehatan: string | null;
  bpjsKetenagakerjaan: string | null;
}

export interface EmployeeDocument {
  id: string;
  kind: EmployeeDocumentKind;
  note: string | null;
  documentNumber: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  mimeType: EmployeeDocumentType;
  sizeBytes: number;
  createdAt: string;
  certificateTypeId: string | null;
  certificateTypeName: string | null;
}

export interface RequiredCertificate {
  typeId: string;
  typeName: string;
  status: CertificateStatus;
  expiresOn: string | null;
}

export interface CertificateTypeOption {
  id: string;
  name: string;
  validMonths: number | null;
}

export interface EmployeeCard {
  position: { title: string; department: string | null } | null;
  verifyUrl: string;
  qrSvg: string;
  issuedAt: string;
  rfidUid: string | null;
  avatarUrl: string | null;
}

export interface EmployeeFile {
  id: string;
  fullName: string;
  email: string;
  employment: EmployeeEmployment | null;
  card: EmployeeCard | null;
  positions: { title: string; department: string }[];
  structureManagers: string[];
  personal: EmployeePersonal | null;
  family: EmployeeFamilyMember[];
  sensitive: EmployeeSensitive | null;
  documents: EmployeeDocument[];
  certificates: RequiredCertificate[];
  access: { employment: boolean; personal: boolean; sensitive: boolean };
  options: {
    locations: { id: string; name: string }[];
    managers: { id: string; name: string }[];
    certificateTypes: CertificateTypeOption[];
  };
}

function hasAny(roles: readonly AppRole[], allowed: readonly AppRole[]): boolean {
  return roles.some((role) => allowed.includes(role));
}

export async function getEmployeeFile(
  userId: string,
  viewer: { id: string; roles: readonly AppRole[] },
): Promise<EmployeeFile | null> {
  const supabase = await createSupabaseServerClient();
  const self = viewer.id === userId;
  const hr = hasAny(viewer.roles, HR_ROLES);
  const access = {
    employment: hr,
    personal: self || hr,
    sensitive: self || hasAny(viewer.roles, SENSITIVE_ROLES),
  };
  const [
    profile,
    employment,
    personal,
    family,
    sensitive,
    documents,
    locations,
    chart,
    types,
    compliance,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, avatar_path")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("employee_profiles")
      .select(
        "nip, employment_status, joined_on, ends_on, work_location_id, manager_id, card_token, card_issued_at, rfid_uid",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    access.personal
      ? supabase.from("employee_personal").select("*").eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    access.personal
      ? supabase
          .from("employee_family")
          .select("id, full_name, relation, birth_date, is_dependent")
          .eq("user_id", userId)
          .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    access.sensitive
      ? supabase.from("employee_sensitive").select("*").eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    access.personal
      ? supabase
          .from("employee_documents")
          .select(
            "id, kind, note, document_number, issued_on, expires_on, mime_type, size_bytes, created_at, certificate_type_id, certificate_type:certificate_types(name)",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    supabase.from("work_locations").select("id, name").order("name"),
    getOrgChart(),
    access.personal
      ? supabase.from("certificate_types").select("id, name, valid_months").order("name")
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("certificate_compliance", { p_user: userId }),
  ]);
  for (const result of [
    profile,
    employment,
    personal,
    family,
    sensitive,
    documents,
    locations,
    types,
    compliance,
  ]) {
    if (result.error) throw new Error(`Data karyawan gagal dimuat: ${result.error.message}`);
  }
  if (!profile.data) return null;
  const people = new Map(
    [...chart.employees, ...chart.owners].map((person) => [person.id, person.name]),
  );
  const locationName = new Map((locations.data ?? []).map((row) => [row.id, row.name]));
  const departmentName = new Map(chart.departments.map((row) => [row.id, row.name]));
  const positionOf = new Map(chart.positions.map((row) => [row.id, row]));
  const held = chart.positions.filter((position) =>
    position.holders.some((holder) => holder.person.id === userId),
  );
  const structureManagers = new Set<string>();
  for (const position of held) {
    let parent = position.parentId ? positionOf.get(position.parentId) : undefined;
    while (parent) {
      const names = parent.holders
        .filter((holder) => holder.person.id !== userId)
        .map((holder) => holder.person.name);
      if (names.length > 0) {
        names.forEach((name) => structureManagers.add(name));
        break;
      }
      parent = parent.parentId ? positionOf.get(parent.parentId) : undefined;
    }
  }
  const work = employment.data;
  let card: EmployeeCard | null = null;
  if (work) {
    const verifyUrl = `${env.NEXT_PUBLIC_SITE_URL}/verifikasi/karyawan/${work.card_token}`;
    const [verification, qr, photo] = await Promise.all([
      supabase.rpc("verify_employee_card", { p_token: work.card_token }),
      qrSvg(verifyUrl),
      avatarUrl(profile.data.avatar_path),
    ]);
    if (verification.error) {
      throw new Error(`Kartu pegawai gagal dimuat: ${verification.error.message}`);
    }
    const parsed = cardVerificationSchema.safeParse(verification.data);
    card = {
      position: parsed.success ? parsed.data.position : null,
      verifyUrl,
      qrSvg: qr,
      issuedAt: work.card_issued_at,
      rfidUid: work.rfid_uid,
      avatarUrl: photo,
    };
  }
  const own = personal.data;
  const secret = sensitive.data;
  return {
    id: profile.data.id,
    fullName: profile.data.full_name,
    email: profile.data.email,
    employment: work
      ? {
          nip: work.nip,
          status: work.employment_status,
          joinedOn: work.joined_on,
          endsOn: work.ends_on,
          workLocationId: work.work_location_id,
          workLocationName: work.work_location_id
            ? (locationName.get(work.work_location_id) ?? null)
            : null,
          managerId: work.manager_id,
          managerName: work.manager_id ? (people.get(work.manager_id) ?? null) : null,
        }
      : null,
    card,
    positions: held.map((position) => ({
      title: position.title,
      department: departmentName.get(position.departmentId) ?? "",
    })),
    structureManagers: [...structureManagers],
    personal: own
      ? {
          birthPlace: own.birth_place,
          birthDate: own.birth_date,
          gender: own.gender,
          maritalStatus: own.marital_status,
          address: own.address,
          domicileAddress: own.domicile_address,
          emergencyName: own.emergency_name,
          emergencyRelation: own.emergency_relation,
          emergencyPhone: own.emergency_phone,
          educationLevel: own.education_level,
          educationInstitution: own.education_institution,
          educationMajor: own.education_major,
          graduationYear: own.graduation_year,
        }
      : null,
    family: (family.data ?? []).map((row) => ({
      id: row.id,
      fullName: row.full_name,
      relation: row.relation,
      birthDate: row.birth_date,
      isDependent: row.is_dependent,
    })),
    sensitive: secret
      ? {
          nik: secret.nik,
          npwp: secret.npwp,
          bankName: secret.bank_name,
          bankAccountNumber: secret.bank_account_number,
          bankAccountName: secret.bank_account_name,
          bpjsKesehatan: secret.bpjs_kesehatan,
          bpjsKetenagakerjaan: secret.bpjs_ketenagakerjaan,
        }
      : null,
    documents: (documents.data ?? []).flatMap((row) => {
      const mimeType = EMPLOYEE_DOCUMENT_TYPES.find((type) => type === row.mime_type);
      return mimeType
        ? [
            {
              id: row.id,
              kind: row.kind,
              note: row.note,
              documentNumber: row.document_number,
              issuedOn: row.issued_on,
              expiresOn: row.expires_on,
              mimeType,
              sizeBytes: row.size_bytes,
              createdAt: row.created_at,
              certificateTypeId: row.certificate_type_id,
              certificateTypeName: row.certificate_type?.name ?? null,
            },
          ]
        : [];
    }),
    certificates: (compliance.data ?? []).flatMap((row) =>
      isCertificateStatus(row.status)
        ? [
            {
              typeId: row.certificate_type_id,
              typeName: row.type_name,
              status: row.status,
              expiresOn: row.expires_on,
            },
          ]
        : [],
    ),
    access,
    options: {
      locations: (locations.data ?? []).map((row) => ({ id: row.id, name: row.name })),
      managers: [...people.entries()]
        .filter(([id]) => id !== userId)
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
      certificateTypes: (types.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        validMonths: row.valid_months,
      })),
    },
  };
}

export async function employeeDocumentUrl(documentId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("employee_documents")
    .select("path")
    .eq("id", documentId)
    .maybeSingle();
  if (!data?.path) return null;
  const { data: signed } = await supabase.storage
    .from("employee-documents")
    .createSignedUrl(data.path, 60);
  return signed?.signedUrl ?? null;
}
