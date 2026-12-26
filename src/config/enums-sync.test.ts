import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ANNOUNCEMENT_AUDIENCES } from "./announcements";
import { APPROVAL_DECISIONS, APPROVAL_DOC_TYPES } from "./approvals";
import { ASSET_CATEGORIES, ASSET_CONDITIONS, ASSET_DISPOSALS, ASSET_STATUSES } from "./assets";
import { ATTENDANCE_ROLES, WORK_REPORT_LABEL } from "./attendance";
import { CONTRACT_STATUSES } from "./contracts";
import { CHANGE_KINDS, CHANGE_STATUSES } from "./employment-changes";
import { CYCLE_STATUSES, ITEM_KINDS, REVIEW_STATUSES } from "./performance";
import {
  CHECKLIST_KINDS,
  CHECKLIST_PARTIES,
  CHECKLIST_STATUSES,
  EXIT_REASONS,
  OFFBOARDING_REASONS,
} from "./onboarding";
import { LEAD_ACTIVITY_TYPES, LEAD_ASSIGNMENT_REASONS, LEAD_SOURCES, LEAD_STAGES } from "./crm";
import {
  EDUCATION_LEVELS,
  EMPLOYEE_DOCUMENT_KINDS,
  EMPLOYMENT_STATUSES,
  FAMILY_RELATIONS,
  GENDERS,
  MARITAL_STATUSES,
} from "./hr";
import {
  HOLIDAY_KINDS,
  LEAVE_ATTACHMENT_RULES,
  LEAVE_DAY_BASES,
  LEAVE_GRANT_KINDS,
  LEAVE_HALVES,
  LEAVE_STATUSES,
} from "./leave";
import { OVERTIME_DAY_KINDS, OVERTIME_STATUSES } from "./overtime";
import {
  BPJS_PROGRAMS,
  PAYROLL_CALCS,
  PAYROLL_COMPONENT_KINDS,
  PAYROLL_LATE_MODES,
  PAYROLL_LINE_KINDS,
  PAYROLL_PERIOD_STATUSES,
  EMPLOYEE_LOAN_STATUSES,
  PPH21_SCHEMES,
  TER_CATEGORIES,
} from "./payroll";
import { APP_ROLES } from "./roles";
import { APPLICATION_STATUSES, INTERVIEW_MODES, INTERVIEW_RESULTS } from "./recruitment";
import { LETTER_PLACEHOLDERS, LETTER_STATUSES, LETTER_SUBJECTS } from "./letters";
import { PROJECT_ROLES, TEAM_KINDS } from "./teams";
import {
  TRAINING_ATTENDANCES,
  TRAINING_KINDS,
  TRAINING_REQUEST_STATUSES,
  TRAINING_RESULTS,
  TRAINING_STATUSES,
} from "./trainings";
import { UNIT_STATUSES } from "./units";
import { WARNING_LEVELS, WARNING_STATUSES } from "./warnings";

const migrationsDir = join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => readFileSync(join(migrationsDir, file), "utf8"))
  .join("\n");

function enumValues(name: string): string[] {
  const match = new RegExp(`create type public\\.${name} as enum \\(([^)]*)\\)`, "i").exec(sql);
  if (!match?.[1]) throw new Error(`Enum ${name} tidak ditemukan di migrasi.`);
  const created = [...match[1].matchAll(/'([^']+)'/g)].map((value) => value[1] ?? "");
  const added = [
    ...sql.matchAll(
      new RegExp(`alter type public\.${name} add value (?:if not exists )?'([^']+)'`, "gi"),
    ),
  ].map((value) => value[1] ?? "");
  return [...created, ...added];
}

describe("enum Postgres sama dengan src/config", () => {
  it("app_role", () => {
    expect(enumValues("app_role")).toEqual([...APP_ROLES]);
  });

  it("unit_status", () => {
    expect(enumValues("unit_status")).toEqual([...UNIT_STATUSES]);
  });

  it("work_report_kind", () => {
    expect(enumValues("work_report_kind")).toEqual(Object.keys(WORK_REPORT_LABEL));
  });

  it("role wajib absensi sama dengan private.must_attend", () => {
    const match = [
      ...sql.matchAll(/function private\.must_attend\(\)[\s\S]*?has_role\(([^)]*)\)/g),
    ].at(-1);
    const roles = [...(match?.[1] ?? "").matchAll(/'([^']+)'/g)].map((value) => value[1]);
    expect(roles).toEqual([...ATTENDANCE_ROLES]);
  });

  it("approval_decision dan approval_doc_type", () => {
    expect(enumValues("approval_decision")).toEqual([...APPROVAL_DECISIONS]);
    expect(enumValues("approval_doc_type")).toEqual([...APPROVAL_DOC_TYPES]);
  });

  it("enum HR", () => {
    expect(enumValues("employment_status")).toEqual([...EMPLOYMENT_STATUSES]);
    expect(enumValues("gender_kind")).toEqual([...GENDERS]);
    expect(enumValues("marital_status")).toEqual([...MARITAL_STATUSES]);
    expect(enumValues("education_level")).toEqual([...EDUCATION_LEVELS]);
    expect(enumValues("family_relation")).toEqual([...FAMILY_RELATIONS]);
    expect(enumValues("employee_document_kind")).toEqual([...EMPLOYEE_DOCUMENT_KINDS]);
  });

  it("enum tim dan proyek", () => {
    expect(enumValues("team_kind")).toEqual([...TEAM_KINDS]);
    expect(enumValues("project_role")).toEqual([...PROJECT_ROLES]);
  });

  it("enum rekrutmen", () => {
    expect(enumValues("application_status").sort()).toEqual([...APPLICATION_STATUSES].sort());
    expect(sql).toMatch(/add value if not exists 'penawaran' before 'diterima'/i);
    expect(enumValues("interview_mode")).toEqual([...INTERVIEW_MODES]);
    expect(enumValues("interview_result")).toEqual([...INTERVIEW_RESULTS]);
  });

  it("enum aset", () => {
    expect(enumValues("asset_category")).toEqual([...ASSET_CATEGORIES]);
    expect(enumValues("asset_condition")).toEqual([...ASSET_CONDITIONS]);
    expect(enumValues("asset_status")).toEqual([...ASSET_STATUSES]);
    expect(enumValues("asset_disposal")).toEqual([...ASSET_DISPOSALS]);
    expect(sql).toMatch(/notification_kind add value if not exists 'aset_diserahkan'/i);
  });

  it("enum onboarding", () => {
    expect(enumValues("hr_checklist_kind")).toEqual([...CHECKLIST_KINDS]);
    expect(enumValues("hr_checklist_party")).toEqual([...CHECKLIST_PARTIES]);
    expect(enumValues("hr_checklist_status")).toEqual([...CHECKLIST_STATUSES]);
    expect(enumValues("offboarding_reason")).toEqual([...OFFBOARDING_REASONS]);
    expect(enumValues("exit_reason")).toEqual([...EXIT_REASONS]);
  });

  it("enum kontrak", () => {
    expect(enumValues("employment_contract_status")).toEqual([...CONTRACT_STATUSES]);
  });

  it("enum mutasi", () => {
    expect(enumValues("employment_change_kind")).toEqual([...CHANGE_KINDS]);
    expect(enumValues("employment_change_status")).toEqual([...CHANGE_STATUSES]);
  });

  it("enum surat peringatan", () => {
    expect(enumValues("warning_level")).toEqual([...WARNING_LEVELS]);
    expect(enumValues("warning_letter_status")).toEqual([...WARNING_STATUSES]);
  });

  it("notifikasi sertifikat", () => {
    expect(sql).toMatch(/notification_kind add value if not exists 'sertifikat_berakhir'/i);
  });

  it("enum pelatihan", () => {
    expect(enumValues("training_kind")).toEqual([...TRAINING_KINDS]);
    expect(enumValues("training_status")).toEqual([...TRAINING_STATUSES]);
    expect(enumValues("training_attendance")).toEqual([...TRAINING_ATTENDANCES]);
    expect(enumValues("training_result")).toEqual([...TRAINING_RESULTS]);
    expect(enumValues("training_request_status")).toEqual([...TRAINING_REQUEST_STATUSES]);
    expect(sql).toMatch(/notification_kind add value if not exists 'pelatihan_peserta'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'pelatihan_diputuskan'/i);
  });

  it("enum surat HR", () => {
    expect(enumValues("hr_letter_status")).toEqual([...LETTER_STATUSES]);
    expect(enumValues("hr_letter_subject")).toEqual([...LETTER_SUBJECTS]);
    expect(sql).toMatch(/approval_doc_type add value if not exists 'surat_hr'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'surat_hr_diajukan'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'surat_hr_diputuskan'/i);
    for (const { key } of LETTER_PLACEHOLDERS) expect(sql).toContain(`'${key}'`);
  });

  it("enum cuti dan izin", () => {
    expect(enumValues("leave_status")).toEqual([...LEAVE_STATUSES]);
    expect(enumValues("leave_half")).toEqual([...LEAVE_HALVES]);
    expect(enumValues("leave_attachment_rule")).toEqual([...LEAVE_ATTACHMENT_RULES]);
    expect(enumValues("leave_day_basis")).toEqual([...LEAVE_DAY_BASES]);
    expect(enumValues("leave_grant_kind")).toEqual([...LEAVE_GRANT_KINDS]);
    expect(enumValues("holiday_kind")).toEqual([...HOLIDAY_KINDS]);
    expect(sql).toMatch(/approval_doc_type add value if not exists 'cuti'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'cuti_diajukan'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'cuti_diputuskan'/i);
  });

  it("enum lembur", () => {
    expect(enumValues("overtime_status")).toEqual([...OVERTIME_STATUSES]);
    expect(enumValues("overtime_day_kind")).toEqual([...OVERTIME_DAY_KINDS]);
    expect(sql).toMatch(/approval_doc_type add value if not exists 'lembur'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'lembur_diajukan'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'lembur_diputuskan'/i);
  });

  it("enum penggajian", () => {
    expect(enumValues("payroll_component_kind")).toEqual([...PAYROLL_COMPONENT_KINDS]);
    expect(enumValues("payroll_calc")).toEqual([...PAYROLL_CALCS]);
    expect(enumValues("payroll_late_mode")).toEqual([...PAYROLL_LATE_MODES]);
    expect(enumValues("payroll_period_status")).toEqual([...PAYROLL_PERIOD_STATUSES]);
    expect(enumValues("payroll_line_kind")).toEqual([...PAYROLL_LINE_KINDS]);
    expect(enumValues("bpjs_program")).toEqual([...BPJS_PROGRAMS]);
    expect(enumValues("ter_category")).toEqual([...TER_CATEGORIES]);
    expect(enumValues("pph21_scheme")).toEqual([...PPH21_SCHEMES]);
  });

  it("enum kasbon", () => {
    expect(enumValues("employee_loan_status")).toEqual([...EMPLOYEE_LOAN_STATUSES]);
    expect(sql).toMatch(/approval_doc_type add value if not exists 'kasbon'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'kasbon_diputuskan'/i);
    expect(sql).toMatch(/notification_kind add value if not exists 'terlambat_berulang'/i);
  });

  it("enum pengumuman", () => {
    expect(enumValues("announcement_audience")).toEqual([...ANNOUNCEMENT_AUDIENCES]);
    expect(sql).toMatch(/notification_kind add value if not exists 'pengumuman'/i);
  });

  it("enum penilaian kinerja", () => {
    expect(enumValues("performance_review_status")).toEqual([...REVIEW_STATUSES]);
    expect(enumValues("performance_cycle_status")).toEqual([...CYCLE_STATUSES]);
    expect(enumValues("performance_item_kind")).toEqual([...ITEM_KINDS]);
  });

  it("enum CRM", () => {
    expect(enumValues("lead_stage")).toEqual([...LEAD_STAGES]);
    expect(enumValues("lead_source_kind")).toEqual([...LEAD_SOURCES]);
    expect(enumValues("lead_activity_type")).toEqual([...LEAD_ACTIVITY_TYPES]);
    expect(enumValues("lead_assignment_reason")).toEqual([...LEAD_ASSIGNMENT_REASONS]);
  });
});
