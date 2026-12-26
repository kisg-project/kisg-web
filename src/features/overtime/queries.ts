import "server-only";
import { HR_ROLES } from "@/config/hr";
import { OVERTIME_RULE_ROLES } from "@/config/overtime";
import type { AppRole } from "@/config/roles";
import { toJakartaDateString } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OvertimeBoard, OvertimeEmployee, OvertimeRequest, OvertimeSettings } from "./types";

const REQUEST_FIELDS =
  "id, number, user_id, work_date, starts_at, ends_at, minutes, day_kind, six_day_week, reason, status, requested_by, decided_at, decision_note, cancelled_at, cancel_note, created_at";

const WAGE_ROLES = [
  ...HR_ROLES,
  "finance",
  "finance_manager",
] as const satisfies readonly AppRole[];

type RequestRow = {
  id: string;
  number: string;
  user_id: string;
  work_date: string;
  starts_at: string;
  ends_at: string;
  minutes: number;
  day_kind: OvertimeRequest["dayKind"];
  six_day_week: boolean;
  reason: string;
  status: OvertimeRequest["status"];
  requested_by: string;
  decided_at: string | null;
  decision_note: string | null;
  cancelled_at: string | null;
  cancel_note: string | null;
  created_at: string;
};

type Detail = {
  id: string;
  actual_minutes: number;
  paid_minutes: number;
  weighted_hours: number;
  hourly_wage: number | null;
  amount: number | null;
};

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const hasAny = (roles: readonly AppRole[], allowed: readonly AppRole[]) =>
  roles.some((role) => allowed.includes(role));

async function enrich(
  rows: readonly RequestRow[],
  details: ReadonlyMap<string, Detail>,
): Promise<OvertimeRequest[]> {
  if (rows.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const ids = rows.map((row) => row.id);
  const [stamps, tasks] = await Promise.all([
    admin.from("approval_stamps").select("doc_id").eq("doc_type", "lembur").in("doc_id", ids),
    admin
      .from("approval_tasks")
      .select("doc_id, assignee_ids")
      .eq("doc_type", "lembur")
      .eq("status", "menunggu")
      .in("doc_id", ids),
  ]);
  fail("Tanda tangan lembur", stamps.error);
  fail("Penyetuju lembur", tasks.error);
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
  return rows.map((row) => {
    const detail = details.get(row.id);
    return {
      id: row.id,
      number: row.number,
      userId: row.user_id,
      fullName: names.get(row.user_id) ?? "Tanpa nama",
      nip: nips.get(row.user_id) ?? null,
      workDate: row.work_date,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      minutes: row.minutes,
      dayKind: row.day_kind,
      sixDayWeek: row.six_day_week,
      reason: row.reason,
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
      actualMinutes: detail?.actual_minutes ?? null,
      paidMinutes: detail?.paid_minutes ?? null,
      weightedHours: detail?.weighted_hours ?? null,
      hourlyWage: detail?.hourly_wage ?? null,
      amount: detail?.amount ?? null,
    };
  });
}

async function teamOf(viewerId: string, everyone: boolean): Promise<OvertimeEmployee[]> {
  const admin = createSupabaseAdminClient();
  const scoped = admin
    .from("employee_profiles")
    .select(
      "user_id, nip, manager_id, profile:profiles!employee_profiles_user_id_fkey(full_name, email, is_active, deleted_at)",
    );
  const [people, roles] = await Promise.all([
    everyone ? scoped : scoped.eq("manager_id", viewerId),
    admin.from("user_roles").select("user_id").in("role", ["owner", "cms", "agen"]),
  ]);
  fail("Karyawan", people.error);
  fail("Role karyawan", roles.error);
  const excluded = new Set((roles.data ?? []).map((row) => row.user_id));
  return (people.data ?? [])
    .filter(
      (row) =>
        row.user_id !== viewerId &&
        row.profile.is_active &&
        row.profile.deleted_at === null &&
        !excluded.has(row.user_id),
    )
    .map((row) => ({
      userId: row.user_id,
      fullName: row.profile.full_name || row.profile.email,
      nip: row.nip,
    }))
    .toSorted((a, b) => a.fullName.localeCompare(b.fullName, "id"));
}

export async function getOvertimeBoard(viewer: {
  id: string;
  roles: readonly AppRole[];
}): Promise<OvertimeBoard> {
  const today = toJakartaDateString(new Date());
  const canManage = hasAny(viewer.roles, HR_ROLES);
  const canEditRules = hasAny(viewer.roles, OVERTIME_RULE_ROLES);
  const seesWages = hasAny(viewer.roles, WAGE_ROLES);
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const [self, requests, settings] = await Promise.all([
    admin.from("employee_profiles").select("user_id").eq("user_id", viewer.id).maybeSingle(),
    supabase
      .from("overtime_requests")
      .select(REQUEST_FIELDS)
      .order("starts_at", { ascending: false })
      .limit(500),
    supabase
      .from("overtime_settings")
      .select(
        "workday_max_minutes, weekly_max_minutes, rest_day_max_minutes, round_minutes, request_before",
      )
      .maybeSingle(),
  ]);
  fail("Data karyawan", self.error);
  fail("Pengajuan lembur", requests.error);
  fail("Aturan lembur", settings.error);
  const rows = requests.data ?? [];
  const details =
    rows.length > 0
      ? await supabase.rpc("overtime_details", { p_ids: rows.map((row) => row.id) })
      : { data: [], error: null };
  fail("Realisasi lembur", details.error);
  const round = settings.data?.round_minutes;
  const settingsView: OvertimeSettings = {
    workdayMaxMinutes: settings.data?.workday_max_minutes ?? 240,
    weeklyMaxMinutes: settings.data?.weekly_max_minutes ?? 1080,
    restDayMaxMinutes: settings.data?.rest_day_max_minutes ?? 660,
    roundMinutes: round === 1 || round === 15 || round === 60 ? round : 30,
    requestBefore: settings.data?.request_before ?? true,
  };
  return {
    viewerId: viewer.id,
    today,
    now: Date.now(),
    canRequest: Boolean(self.data) && !viewer.roles.includes("owner"),
    canManage,
    canEditRules,
    seesWages,
    team: await teamOf(viewer.id, canManage),
    requests: await enrich(rows, new Map((details.data ?? []).map((row) => [row.id, row]))),
    settings: settingsView,
  };
}

export async function getOvertimeRequestsByIds(ids: readonly string[]): Promise<OvertimeRequest[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("overtime_requests")
    .select(REQUEST_FIELDS)
    .in("id", [...ids]);
  fail("Pengajuan lembur", error);
  return enrich(data ?? [], new Map());
}
