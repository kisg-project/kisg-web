import "server-only";
import { siteConfig } from "@/config/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Letter, LetterBoard, LetterStamp } from "./types";
import { fillLetter, letterValues } from "./utils";

const LETTER_FIELDS =
  "id, number, type_id, type_name, user_id, purpose, destination, task_starts_on, task_ends_on, body, status, requested_by, review_note, decision_note, issued_on, created_at";

type LetterRow = {
  id: string;
  number: string;
  type_id: string;
  type_name: string;
  user_id: string;
  purpose: string;
  destination: string | null;
  task_starts_on: string | null;
  task_ends_on: string | null;
  body: string | null;
  status: Letter["status"];
  requested_by: string;
  review_note: string | null;
  decision_note: string | null;
  issued_on: string | null;
  created_at: string;
};

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

async function enrich(rows: readonly LetterRow[]): Promise<Letter[]> {
  if (rows.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const people = [...new Set(rows.flatMap((row) => [row.user_id, row.requested_by]))];
  const [profiles, employees, stamps] = await Promise.all([
    admin.from("profiles").select("id, full_name, email").in("id", people),
    admin.from("employee_profiles").select("user_id, nip").in("user_id", people),
    admin
      .from("approval_stamps")
      .select("doc_id, signer_name, signer_role, signed_at, verify_code")
      .eq("doc_type", "surat_hr")
      .eq("decision", "disetujui")
      .in(
        "doc_id",
        rows.filter((row) => row.status === "terbit").map((row) => row.id),
      ),
  ]);
  fail("Nama karyawan", profiles.error);
  fail("NIP karyawan", employees.error);
  fail("Cap surat", stamps.error);
  const names = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name || row.email]));
  const nips = new Map((employees.data ?? []).map((row) => [row.user_id, row.nip]));
  const stampOf = new Map<string, LetterStamp>(
    (stamps.data ?? []).map((row) => [
      row.doc_id,
      {
        signerName: row.signer_name,
        signerRole: row.signer_role,
        signedAt: row.signed_at,
        verifyCode: row.verify_code,
      },
    ]),
  );
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    typeId: row.type_id,
    typeName: row.type_name,
    userId: row.user_id,
    fullName: names.get(row.user_id) ?? "Tanpa nama",
    nip: nips.get(row.user_id) ?? null,
    purpose: row.purpose,
    destination: row.destination,
    taskStartsOn: row.task_starts_on,
    taskEndsOn: row.task_ends_on,
    body: row.body,
    status: row.status,
    requestedBy: row.requested_by,
    requesterName: names.get(row.requested_by) ?? "Tanpa nama",
    reviewNote: row.review_note,
    decisionNote: row.decision_note,
    issuedOn: row.issued_on,
    createdAt: row.created_at,
    stamp: stampOf.get(row.id) ?? null,
  }));
}

export async function getLetterBoard(viewer: {
  id: string;
  canManage: boolean;
  canEditTemplates: boolean;
}): Promise<LetterBoard> {
  const supabase = await createSupabaseServerClient();
  const [letters, types, candidates] = await Promise.all([
    supabase
      .from("hr_letters")
      .select(LETTER_FIELDS)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("hr_letter_types")
      .select("id, name, body, subject, needs_assignment, self_service")
      .eq("is_active", true)
      .order("sort_order"),
    viewer.canManage
      ? supabase.rpc("hr_letter_candidates")
      : Promise.resolve({ data: [], error: null }),
  ]);
  fail("Surat", letters.error);
  fail("Jenis surat", types.error);
  fail("Karyawan", candidates.error);
  return {
    viewerId: viewer.id,
    canManage: viewer.canManage,
    canEditTemplates: viewer.canEditTemplates,
    letters: await enrich(letters.data ?? []),
    types: (types.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      body: row.body,
      subject: row.subject,
      needsAssignment: row.needs_assignment,
      selfService: row.self_service,
    })),
    candidates: (candidates.data ?? []).map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      nip: row.nip,
      isActive: row.is_active,
    })),
  };
}

export async function getLettersByIds(ids: readonly string[]): Promise<Letter[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("hr_letters")
    .select(LETTER_FIELDS)
    .in("id", [...ids]);
  fail("Surat", error);
  return enrich(data ?? []);
}

export async function draftLetterBody(letterId: string): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  const { data: letter, error } = await admin
    .from("hr_letters")
    .select("user_id, type_id, purpose, destination, task_starts_on, task_ends_on, body")
    .eq("id", letterId)
    .maybeSingle();
  fail("Surat", error);
  if (!letter) return null;
  if (letter.body) return letter.body;
  const [type, profile, employee, holders, pay] = await Promise.all([
    admin.from("hr_letter_types").select("body").eq("id", letter.type_id).single(),
    admin.from("profiles").select("full_name, email").eq("id", letter.user_id).single(),
    admin
      .from("employee_profiles")
      .select("nip, employment_status, joined_on, ends_on")
      .eq("user_id", letter.user_id)
      .maybeSingle(),
    admin
      .from("position_holders")
      .select(
        "ended_at, position:positions(title, level, sort_order, department:departments(name))",
      )
      .eq("user_id", letter.user_id)
      .order("started_at", { ascending: false }),
    admin
      .from("employee_compensation")
      .select("base_salary, fixed_allowance")
      .eq("user_id", letter.user_id)
      .maybeSingle(),
  ]);
  fail("Template surat", type.error);
  fail("Profil karyawan", profile.error);
  fail("Data karyawan", employee.error);
  fail("Jabatan", holders.error);
  fail("Gaji", pay.error);
  const held = holders.data ?? [];
  const active = held.filter((row) => row.ended_at === null);
  const pool = active.length > 0 ? active : held.slice(0, 1);
  const primary = pool
    .map((row) => row.position)
    .toSorted((a, b) => a.level - b.level || a.sort_order - b.sort_order)[0];
  const monthly =
    pay.data && (pay.data.base_salary !== null || pay.data.fixed_allowance !== null)
      ? (pay.data.base_salary ?? 0) + (pay.data.fixed_allowance ?? 0)
      : null;
  if (!type.data || !profile.data) return null;
  return fillLetter(
    type.data.body,
    letterValues({
      fullName: profile.data.full_name || profile.data.email,
      nip: employee.data?.nip ?? null,
      position: primary?.title ?? null,
      department: primary?.department.name ?? null,
      employmentStatus: employee.data?.employment_status ?? null,
      joinedOn: employee.data?.joined_on ?? null,
      endsOn: employee.data?.ends_on ?? null,
      monthlyPay: monthly,
      purpose: letter.purpose,
      destination: letter.destination,
      taskStartsOn: letter.task_starts_on,
      taskEndsOn: letter.task_ends_on,
      company: siteConfig.legalName,
    }),
  );
}
