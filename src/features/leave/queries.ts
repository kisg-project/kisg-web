import "server-only";
import { HR_ROLES } from "@/config/hr";
import { LEAVE_RULE_ROLES } from "@/config/leave";
import type { AppRole } from "@/config/roles";
import { toJakartaDateString } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LeaveBalance, LeaveBoard, LeaveEmployee, LeaveGrantRow, LeaveRequest } from "./types";

const REQUEST_FIELDS =
  "id, number, user_id, type_id, type_name, uses_balance, paid, starts_on, ends_on, half, days, reason, handover, attachment_path, attachment_type, status, requested_by, decided_at, decision_note, cancelled_at, cancel_note, created_at";

type RequestRow = {
  id: string;
  number: string;
  user_id: string;
  type_id: string;
  type_name: string;
  uses_balance: boolean;
  paid: boolean;
  starts_on: string;
  ends_on: string;
  half: LeaveRequest["half"];
  days: number;
  reason: string;
  handover: string | null;
  attachment_path: string | null;
  attachment_type: string | null;
  status: LeaveRequest["status"];
  requested_by: string;
  decided_at: string | null;
  decision_note: string | null;
  cancelled_at: string | null;
  cancel_note: string | null;
  created_at: string;
};

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const hasAny = (roles: readonly AppRole[], allowed: readonly AppRole[]) =>
  roles.some((role) => allowed.includes(role));

async function enrich(rows: readonly RequestRow[]): Promise<LeaveRequest[]> {
  if (rows.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const ids = rows.map((row) => row.id);
  const [stamps, tasks] = await Promise.all([
    admin.from("approval_stamps").select("doc_id").eq("doc_type", "cuti").in("doc_id", ids),
    admin
      .from("approval_tasks")
      .select("doc_id, assignee_ids")
      .eq("doc_type", "cuti")
      .eq("status", "menunggu")
      .in("doc_id", ids),
  ]);
  fail("Tanda tangan cuti", stamps.error);
  fail("Penyetuju cuti", tasks.error);
  const people = [
    ...new Set([
      ...rows.flatMap((row) => [row.user_id, row.requested_by]),
      ...(tasks.data ?? []).flatMap((row) => row.assignee_ids),
    ]),
  ];
  const [profiles, employees] = await Promise.all([
    admin.from("profiles").select("id, full_name, email").in("id", people),
    admin.from("employee_profiles").select("user_id, nip").in("user_id", people),
  ]);
  fail("Nama karyawan", profiles.error);
  fail("NIP karyawan", employees.error);
  const names = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name || row.email]));
  const nips = new Map((employees.data ?? []).map((row) => [row.user_id, row.nip]));
  const signed = new Set((stamps.data ?? []).map((row) => row.doc_id));
  const waiting = new Map(
    (tasks.data ?? []).map((row) => [
      row.doc_id,
      row.assignee_ids.map((person) => names.get(person) ?? "Penyetuju").join(", "),
    ]),
  );
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    userId: row.user_id,
    fullName: names.get(row.user_id) ?? "Tanpa nama",
    nip: nips.get(row.user_id) ?? null,
    typeId: row.type_id,
    typeName: row.type_name,
    usesBalance: row.uses_balance,
    paid: row.paid,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    half: row.half,
    days: row.days,
    reason: row.reason,
    handover: row.handover,
    attachmentPath: row.attachment_path,
    attachmentType: row.attachment_type,
    status: row.status,
    requestedBy: row.requested_by,
    requesterName: names.get(row.requested_by) ?? "Tanpa nama",
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    cancelledAt: row.cancelled_at,
    cancelNote: row.cancel_note,
    createdAt: row.created_at,
    signed: signed.has(row.id),
    waitingFor: row.status === "menunggu" ? (waiting.get(row.id) ?? null) : null,
  }));
}

async function employeeBalances(
  today: string,
  requests: readonly LeaveRequest[],
): Promise<LeaveEmployee[]> {
  const admin = createSupabaseAdminClient();
  const [people, roles, personal, grants] = await Promise.all([
    admin
      .from("employee_profiles")
      .select(
        "user_id, nip, profile:profiles!employee_profiles_user_id_fkey(full_name, email, is_active, deleted_at)",
      ),
    admin.from("user_roles").select("user_id, role").in("role", ["owner", "cms", "agen"]),
    admin.from("employee_personal").select("user_id, gender"),
    admin
      .from("leave_grants")
      .select("id, user_id, kind, year, days, starts_on, expires_on, note")
      .gte("expires_on", today)
      .order("expires_on"),
  ]);
  fail("Karyawan", people.error);
  fail("Role karyawan", roles.error);
  fail("Data pribadi", personal.error);
  fail("Saldo cuti", grants.error);
  const grantIds = (grants.data ?? []).map((row) => row.id);
  const usages =
    grantIds.length > 0
      ? await admin.from("leave_usages").select("grant_id, days").in("grant_id", grantIds)
      : { data: [], error: null };
  fail("Pemakaian cuti", usages.error);
  const usedOf = new Map<string, number>();
  for (const row of usages.data ?? [])
    usedOf.set(row.grant_id, (usedOf.get(row.grant_id) ?? 0) + row.days);
  const excluded = new Set((roles.data ?? []).map((row) => row.user_id));
  const genderOf = new Map((personal.data ?? []).map((row) => [row.user_id, row.gender]));
  const grantsOf = new Map<string, LeaveGrantRow[]>();
  for (const row of grants.data ?? []) {
    const list = grantsOf.get(row.user_id) ?? [];
    list.push({
      id: row.id,
      kind: row.kind,
      year: row.year,
      days: row.days,
      left: row.days - (usedOf.get(row.id) ?? 0),
      startsOn: row.starts_on,
      expiresOn: row.expires_on,
      note: row.note,
    });
    grantsOf.set(row.user_id, list);
  }
  return (people.data ?? [])
    .filter(
      (row) =>
        row.profile.is_active && row.profile.deleted_at === null && !excluded.has(row.user_id),
    )
    .map((row) => {
      const list = grantsOf.get(row.user_id) ?? [];
      return {
        userId: row.user_id,
        fullName: row.profile.full_name || row.profile.email,
        nip: row.nip,
        gender: genderOf.get(row.user_id) ?? null,
        available: list
          .filter((grant) => grant.startsOn <= today)
          .reduce((sum, grant) => sum + grant.left, 0),
        pending: requests
          .filter(
            (item) => item.userId === row.user_id && item.status === "menunggu" && item.usesBalance,
          )
          .reduce((sum, item) => sum + item.days, 0),
        grants: list,
      };
    })
    .toSorted((a, b) => a.fullName.localeCompare(b.fullName, "id"));
}

export async function getLeaveBoard(viewer: {
  id: string;
  roles: readonly AppRole[];
}): Promise<LeaveBoard> {
  const today = toJakartaDateString(new Date());
  const canManage = hasAny(viewer.roles, HR_ROLES);
  const canEditRules = hasAny(viewer.roles, LEAVE_RULE_ROLES);
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const [self, personal] = await Promise.all([
    admin.from("employee_profiles").select("user_id").eq("user_id", viewer.id).maybeSingle(),
    admin.from("employee_personal").select("gender").eq("user_id", viewer.id).maybeSingle(),
  ]);
  fail("Data karyawan", self.error);
  fail("Data pribadi", personal.error);
  const canRequest = Boolean(self.data) && !viewer.roles.includes("owner");
  const [requests, types, holidays, settings, balance] = await Promise.all([
    supabase
      .from("leave_requests")
      .select(REQUEST_FIELDS)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("leave_types")
      .select(
        "id, name, description, uses_balance, paid, attachment_rule, day_basis, max_days, min_notice_days, allow_half_day, gender",
      )
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("public_holidays")
      .select("holiday_on, name, kind")
      .gte("holiday_on", `${today.slice(0, 4)}-01-01`)
      .order("holiday_on"),
    supabase
      .from("leave_settings")
      .select(
        "annual_days, eligible_after_months, prorate_first_year, carry_over_max, carry_over_expires_month",
      )
      .maybeSingle(),
    canRequest ? supabase.rpc("leave_balance") : Promise.resolve({ data: [], error: null }),
  ]);
  fail("Pengajuan cuti", requests.error);
  fail("Jenis cuti", types.error);
  fail("Hari libur", holidays.error);
  fail("Aturan cuti", settings.error);
  fail("Saldo cuti", balance.error);
  const list = await enrich(requests.data ?? []);
  const mine = balance.data?.[0];
  const myBalance: LeaveBalance | null = mine
    ? {
        available: mine.available,
        pending: mine.pending,
        annual: mine.annual,
        carried: mine.carried,
        adjusted: mine.adjusted,
        used: mine.used,
        carryExpiresOn: mine.carry_expires_on,
        nextGrantOn: mine.next_grant_on,
        eligibleOn: mine.eligible_on,
      }
    : null;
  return {
    viewerId: viewer.id,
    today,
    canRequest,
    canManage,
    canEditRules,
    viewerGender: personal.data?.gender ?? null,
    balance: myBalance,
    requests: list,
    types: (types.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      usesBalance: row.uses_balance,
      paid: row.paid,
      attachmentRule: row.attachment_rule,
      dayBasis: row.day_basis,
      maxDays: row.max_days,
      minNoticeDays: row.min_notice_days,
      allowHalfDay: row.allow_half_day,
      gender: row.gender,
    })),
    holidays: (holidays.data ?? []).map((row) => ({
      date: row.holiday_on,
      name: row.name,
      kind: row.kind,
    })),
    settings: {
      annualDays: settings.data?.annual_days ?? 12,
      eligibleAfterMonths: settings.data?.eligible_after_months ?? 12,
      prorateFirstYear: settings.data?.prorate_first_year ?? true,
      carryOverMax: settings.data?.carry_over_max ?? 0,
      carryOverExpiresMonth: settings.data?.carry_over_expires_month ?? 3,
    },
    employees: canManage ? await employeeBalances(today, list) : [],
  };
}

export async function getLeaveRequestsByIds(ids: readonly string[]): Promise<LeaveRequest[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("leave_requests")
    .select(REQUEST_FIELDS)
    .in("id", [...ids]);
  fail("Pengajuan cuti", error);
  return enrich(data ?? []);
}
