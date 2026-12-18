import type { ReactNode } from "react";
import { CERTIFICATE_STATUS_LABEL, CERTIFICATE_STATUS_TONE } from "@/config/certificates";
import {
  EDUCATION_LEVEL_LABEL,
  EMPLOYMENT_STATUS_LABEL,
  FAMILY_RELATION_LABEL,
  GENDER_LABEL,
  MARITAL_STATUS_LABEL,
} from "@/config/hr";
import { formatDateWIB, formatPhoneDisplay, toJakartaDateString } from "@/lib/format";
import type { EmployeeFile } from "../queries";
import {
  EmploymentDialog,
  FamilyMemberDialog,
  PersonalDialog,
  RemoveFamilyMemberButton,
  SensitiveDialog,
} from "./employee-dialogs";
import { EmployeeCardPanel } from "./employee-card";
import { EmployeeDocuments } from "./employee-documents";

const EMPTY = "Belum diisi";

function masked(value: string | null): string {
  if (!value) return EMPTY;
  return value.length <= 4 ? value : `${"•".repeat(4)} ${value.slice(-4)}`;
}

function Rows({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      {rows.map(([term, value]) => (
        <div key={term} className="grid min-w-0 gap-0.5">
          <dt className="text-[0.6875rem] font-medium text-muted-foreground">{term}</dt>
          <dd className="text-[0.8125rem] break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Panel({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmployeeFileView({ file, self }: { file: EmployeeFile; self: boolean }) {
  const work = file.employment;
  const personal = file.personal;
  const secret = file.sensitive;
  const manager =
    work?.managerName ??
    (file.structureManagers.length > 0 ? `${file.structureManagers.join(", ")} (struktur)` : EMPTY);
  return (
    <div className="grid gap-4">
      <Panel
        id="karyawan-kerja"
        title="Profil kerja"
        action={file.access.employment ? <EmploymentDialog file={file} /> : null}
      >
        <Rows
          rows={[
            ["NIP", work?.nip ?? EMPTY],
            ["Status kerja", work ? EMPLOYMENT_STATUS_LABEL[work.status] : EMPTY],
            ["Tanggal masuk", work ? formatDateWIB(work.joinedOn) : EMPTY],
            ...(work?.endsOn ? [["Berakhir", formatDateWIB(work.endsOn)] as const] : []),
            [
              "Jabatan",
              file.positions.length > 0
                ? file.positions
                    .map((position) =>
                      position.department
                        ? `${position.title}, ${position.department}`
                        : position.title,
                    )
                    .join("; ")
                : "Belum ada jabatan",
            ],
            ["Atasan langsung", manager],
            ["Lokasi kerja", work?.workLocationName ?? EMPTY],
          ]}
        />
      </Panel>

      {file.access.personal && work && file.card ? (
        <EmployeeCardPanel
          userId={file.id}
          fullName={file.fullName}
          nip={work.nip}
          card={file.card}
          canManage={file.access.employment}
        />
      ) : null}

      {file.access.personal ? (
        <Panel id="karyawan-pribadi" title="Data pribadi" action={<PersonalDialog file={file} />}>
          <Rows
            rows={[
              [
                "Tempat dan tanggal lahir",
                personal?.birthPlace || personal?.birthDate
                  ? [
                      personal.birthPlace,
                      personal.birthDate ? formatDateWIB(personal.birthDate) : null,
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : EMPTY,
              ],
              ["Jenis kelamin", personal?.gender ? GENDER_LABEL[personal.gender] : EMPTY],
              [
                "Status perkawinan",
                personal?.maritalStatus ? MARITAL_STATUS_LABEL[personal.maritalStatus] : EMPTY,
              ],
              ["Alamat KTP", personal?.address ?? EMPTY],
              ["Alamat domisili", personal?.domicileAddress ?? EMPTY],
              [
                "Kontak darurat",
                personal?.emergencyName
                  ? [
                      personal.emergencyName,
                      personal.emergencyRelation,
                      personal.emergencyPhone ? formatPhoneDisplay(personal.emergencyPhone) : null,
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : EMPTY,
              ],
              [
                "Pendidikan terakhir",
                personal?.educationLevel
                  ? [
                      EDUCATION_LEVEL_LABEL[personal.educationLevel],
                      personal.educationInstitution,
                      personal.educationMajor,
                      personal.graduationYear ? String(personal.graduationYear) : null,
                    ]
                      .filter(Boolean)
                      .join(", ")
                  : EMPTY,
              ],
            ]}
          />
        </Panel>
      ) : null}

      {file.access.personal ? (
        <Panel
          id="karyawan-keluarga"
          title="Keluarga"
          action={<FamilyMemberDialog userId={file.id} />}
        >
          {file.family.length === 0 ? (
            <p className="text-[0.8125rem] text-muted-foreground">Belum ada data keluarga.</p>
          ) : (
            <ul aria-label="Anggota keluarga" className="grid gap-2">
              {file.family.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[0.8125rem] font-medium">{member.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        FAMILY_RELATION_LABEL[member.relation],
                        member.birthDate ? formatDateWIB(member.birthDate) : null,
                        member.isDependent ? "Tanggungan" : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <FamilyMemberDialog userId={file.id} member={member} />
                    <RemoveFamilyMemberButton member={member} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {file.certificates.length > 0 ? (
        <Panel id="karyawan-sertifikat" title="Sertifikat wajib">
          <ul aria-label="Sertifikat wajib" className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {file.certificates.map((item) => (
              <li
                key={item.typeId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-medium">{item.typeName}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.expiresOn
                      ? `Berlaku sampai ${formatDateWIB(item.expiresOn)}`
                      : item.status === "berlaku"
                        ? "Tanpa masa berlaku"
                        : "Unggah di bagian dokumen"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${CERTIFICATE_STATUS_TONE[item.status]}`}
                >
                  {CERTIFICATE_STATUS_LABEL[item.status]}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {file.access.personal ? (
        <EmployeeDocuments
          userId={file.id}
          documents={file.documents}
          certificateTypes={file.options.certificateTypes}
          today={toJakartaDateString(new Date())}
        />
      ) : null}

      {file.access.sensitive ? (
        <Panel
          id="karyawan-sensitif"
          title="Rekening dan identitas"
          action={<SensitiveDialog file={file} />}
        >
          <Rows
            rows={[
              ["NIK", masked(secret?.nik ?? null)],
              ["NPWP", masked(secret?.npwp ?? null)],
              [
                "Rekening",
                secret?.bankAccountNumber
                  ? `${secret.bankName ?? "Bank"} ${masked(secret.bankAccountNumber)}${secret.bankAccountName ? `, a.n. ${secret.bankAccountName}` : ""}`
                  : EMPTY,
              ],
              ["BPJS Kesehatan", masked(secret?.bpjsKesehatan ?? null)],
              ["BPJS Ketenagakerjaan", masked(secret?.bpjsKetenagakerjaan ?? null)],
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {self
              ? "Hanya terlihat oleh Anda, owner, dan keuangan."
              : "Hanya terlihat oleh karyawan ini, owner, dan keuangan."}
          </p>
        </Panel>
      ) : null}
    </div>
  );
}
