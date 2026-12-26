import "server-only";
import { OVERTIME_WAGE_ROLES } from "@/config/overtime";
import type { AppRole } from "@/config/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LeaveReport, ReportPerson } from "./types";
import { monthRange } from "./utils";

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

async function peopleOf(ids: readonly string[]): Promise<Map<string, ReportPerson>> {
  if (ids.length === 0) return new Map();
  const admin = createSupabaseAdminClient();
  const [profiles, employees] = await Promise.all([
    admin.from("profiles").select("id, full_name, email").in("id", ids),
    admin.from("employee_profiles").select("user_id, nip").in("user_id", ids),
  ]);
  fail("Nama karyawan", profiles.error);
  fail("NIP karyawan", employees.error);
  const nips = new Map((employees.data ?? []).map((row) => [row.user_id, row.nip]));
  return new Map(
    (profiles.data ?? []).map((row) => [
      row.id,
      { userId: row.id, fullName: row.full_name || row.email, nip: nips.get(row.id) ?? null },
    ]),
  );
}

export async function getLeaveReport(
  viewer: { id: string; roles: readonly AppRole[] },
  month: string,
): Promise<LeaveReport> {
  const { from, to, label } = monthRange(month);
  const supabase = await createSupabaseServerClient();
  const [leaves, overtime] = await Promise.all([
    supabase.rpc("leave_period_report", { p_from: from, p_to: to }),
    supabase
      .from("overtime_requests")
      .select("id, number, user_id, work_date, starts_at, ends_at, day_kind, minutes")
      .eq("status", "disetujui")
      .gte("work_date", from)
      .lte("work_date", to)
      .order("starts_at")
      .limit(5000),
  ]);
  fail("Cuti dan izin", leaves.error);
  fail("Lembur", overtime.error);
  const leaveRows = leaves.data ?? [];
  const overtimeRows = overtime.data ?? [];
  const details =
    overtimeRows.length > 0
      ? await supabase.rpc("overtime_details", { p_ids: overtimeRows.map((row) => row.id) })
      : { data: [], error: null };
  fail("Realisasi lembur", details.error);
  const detailOf = new Map((details.data ?? []).map((row) => [row.id, row]));
  const people = await peopleOf([
    ...new Set([...leaveRows.map((row) => row.user_id), ...overtimeRows.map((row) => row.user_id)]),
  ]);
  const personOf = (userId: string): ReportPerson =>
    people.get(userId) ?? { userId, fullName: "Tanpa nama", nip: null };
  return {
    month,
    from,
    to,
    label,
    seesWages:
      viewer.roles.some((role) => (OVERTIME_WAGE_ROLES as readonly AppRole[]).includes(role)) ||
      [...leaveRows, ...overtimeRows].every((row) => row.user_id === viewer.id),
    leaves: leaveRows.map((row) => ({
      ...personOf(row.user_id),
      id: row.id,
      number: row.number,
      typeName: row.type_name,
      usesBalance: row.uses_balance,
      paid: row.paid,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      half: row.half,
      days: row.days,
      periodDays: row.period_days,
    })),
    overtime: overtimeRows.map((row) => {
      const detail = detailOf.get(row.id);
      return {
        ...personOf(row.user_id),
        id: row.id,
        number: row.number,
        workDate: row.work_date,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        dayKind: row.day_kind,
        minutes: row.minutes,
        actualMinutes: detail?.actual_minutes ?? null,
        paidMinutes: detail?.paid_minutes ?? 0,
        weightedHours: detail?.weighted_hours ?? 0,
        amount: detail?.amount ?? null,
      };
    }),
  };
}
