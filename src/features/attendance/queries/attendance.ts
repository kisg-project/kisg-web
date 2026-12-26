import "server-only";
import { mustAttend } from "@/config/attendance";
import { hasPortalRole, ROLE_LABELS, type AppRole } from "@/config/roles";
import { workdaysFor, type ScheduleRule } from "../utils/schedule";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export function serverTimeMs(): number {
  return Date.now();
}

export async function getFaceStatus(): Promise<{ required: boolean; enrolled: boolean }> {
  const supabase = await createSupabaseServerClient();
  const [settings, enrolled] = await Promise.all([
    supabase.from("face_settings").select("required").maybeSingle(),
    supabase.rpc("my_face_enrolled"),
  ]);
  if (settings.error) throw new Error(`Pengaturan wajah gagal dibaca: ${settings.error.message}`);
  if (enrolled.error) throw new Error(`Status wajah gagal dibaca: ${enrolled.error.message}`);
  return { required: settings.data?.required ?? true, enrolled: enrolled.data };
}

export function todayWib(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(at);
}

export interface AttendanceDay {
  id: string;
  workDate: string;
  clockInAt: string;
  clockInLocation: string | null;
  lateMinutes: number;
  clockInKind: "kantor" | "proyek" | null;
  clockInFlexible: boolean;
  clockInArea: string | null;
  clockInPoint: { lat: number; lng: number };
  clockOutAt: string | null;
  clockOutLocation: string | null;
  clockOutKind: "kantor" | "proyek" | null;
  clockOutFlexible: boolean;
  clockOutArea: string | null;
  clockOutPoint: { lat: number; lng: number } | null;
  earlyMinutes: number;
  movedLocation: boolean;
  delayed: boolean;
  colorChecked: boolean;
  forgotClockOut: boolean;
  corrected: boolean;
  faceScore: number | null;
}

export interface PendingException {
  id: string;
  kind: "masuk" | "pulang";
  requestedAt: string;
  status: "menunggu" | "disetujui" | "ditolak";
}

const RECORD_SELECT =
  "id, work_date, clock_in_at, late_minutes, clock_out_at, early_minutes, clock_in_location_id, clock_out_location_id, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_in_flexible, clock_out_flexible, clock_in_area, clock_out_area, clock_in_delayed, clock_out_delayed, clock_in_liveness, clock_out_liveness, forgot_clock_out, clock_out_correction_id, clock_in_face_score, clock_out_face_score, clock_in:work_locations!attendance_records_clock_in_location_id_fkey(name, kind), clock_out:work_locations!attendance_records_clock_out_location_id_fkey(name, kind)";

type RecordRow = {
  id: string;
  work_date: string;
  clock_in_at: string;
  late_minutes: number;
  clock_out_at: string | null;
  early_minutes: number;
  clock_in_location_id: string | null;
  clock_out_location_id: string | null;
  clock_in_lat: number;
  clock_in_lng: number;
  clock_out_lat: number | null;
  clock_out_lng: number | null;
  clock_in_flexible: boolean;
  clock_out_flexible: boolean;
  clock_in_area: string | null;
  clock_out_area: string | null;
  clock_in_delayed: boolean;
  clock_out_delayed: boolean;
  clock_in_liveness: "warna" | "kedip" | null;
  clock_out_liveness: "warna" | "kedip" | null;
  forgot_clock_out: boolean;
  clock_out_correction_id: string | null;
  clock_in_face_score: number | null;
  clock_out_face_score: number | null;
  clock_in: { name: string; kind: "kantor" | "proyek" } | null;
  clock_out: { name: string; kind: "kantor" | "proyek" } | null;
};

function toDay(row: RecordRow): AttendanceDay {
  return {
    id: row.id,
    workDate: row.work_date,
    clockInAt: row.clock_in_at,
    clockInLocation: row.clock_in?.name ?? null,
    clockInKind: row.clock_in?.kind ?? null,
    clockInFlexible: row.clock_in_flexible,
    clockInArea: row.clock_in_area,
    clockInPoint: { lat: row.clock_in_lat, lng: row.clock_in_lng },
    lateMinutes: row.late_minutes,
    clockOutAt: row.clock_out_at,
    clockOutLocation: row.clock_out?.name ?? null,
    clockOutKind: row.clock_out?.kind ?? null,
    clockOutFlexible: row.clock_out_flexible,
    clockOutArea: row.clock_out_area,
    clockOutPoint:
      row.clock_out_lat === null || row.clock_out_lng === null
        ? null
        : { lat: row.clock_out_lat, lng: row.clock_out_lng },
    earlyMinutes: row.early_minutes,
    movedLocation: Boolean(
      row.clock_out_location_id &&
      row.clock_in_location_id &&
      row.clock_out_location_id !== row.clock_in_location_id,
    ),
    delayed: row.clock_in_delayed || row.clock_out_delayed,
    colorChecked: row.clock_in_liveness !== "kedip" && row.clock_out_liveness !== "kedip",
    forgotClockOut: row.forgot_clock_out,
    corrected: row.clock_out_correction_id !== null,
    faceScore:
      row.clock_in_face_score === null && row.clock_out_face_score === null
        ? null
        : Math.min(row.clock_in_face_score ?? 1, row.clock_out_face_score ?? 1),
  };
}

export interface MyCorrection {
  id: string;
  recordId: string;
  workDate: string;
  clockOutAt: string;
  reason: string;
  status: "menunggu" | "disetujui" | "ditolak";
  decisionNote: string | null;
}

export const CORRECTION_WINDOW_DAYS = 30;

export async function getMyAttendance(userId: string): Promise<{
  today: AttendanceDay | null;
  history: AttendanceDay[];
  exceptions: PendingException[];
  needsCorrection: AttendanceDay[];
  corrections: MyCorrection[];
}> {
  const supabase = await createSupabaseServerClient();
  const today = todayWib();
  const since = addDays(today, -CORRECTION_WINDOW_DAYS);
  const [records, exceptions, open, corrections] = await Promise.all([
    supabase
      .from("attendance_records")
      .select(RECORD_SELECT)
      .eq("user_id", userId)
      .order("work_date", { ascending: false })
      .limit(8),
    supabase
      .from("attendance_exceptions")
      .select("id, kind, requested_at, status")
      .eq("user_id", userId)
      .eq("work_date", today)
      .order("requested_at", { ascending: false }),
    supabase
      .from("attendance_records")
      .select(RECORD_SELECT)
      .eq("user_id", userId)
      .is("clock_out_at", null)
      .lt("work_date", today)
      .gte("work_date", since)
      .order("work_date", { ascending: false }),
    supabase
      .from("attendance_corrections")
      .select("id, record_id, work_date, clock_out_at, reason, status, decision_note")
      .eq("user_id", userId)
      .gte("work_date", since)
      .order("created_at", { ascending: false }),
  ]);
  if (records.error) throw new Error(`Gagal memuat absensi: ${records.error.message}`);
  const days = (records.data as unknown as RecordRow[]).map(toDay);
  const myCorrections: MyCorrection[] = (corrections.data ?? []).map((row) => ({
    id: row.id,
    recordId: row.record_id,
    workDate: row.work_date,
    clockOutAt: row.clock_out_at,
    reason: row.reason,
    status: row.status,
    decisionNote: row.decision_note,
  }));
  const waiting = new Set(
    myCorrections.filter((row) => row.status === "menunggu").map((row) => row.recordId),
  );
  return {
    today: days.find((day) => day.workDate === today) ?? null,
    history: days.filter((day) => day.workDate !== today).slice(0, 7),
    exceptions: (exceptions.data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      requestedAt: row.requested_at,
      status: row.status,
    })),
    needsCorrection: ((open.data ?? []) as unknown as RecordRow[])
      .map(toDay)
      .filter((day) => !waiting.has(day.id)),
    corrections: myCorrections,
  };
}

export interface CorrectionRequest {
  id: string;
  userName: string;
  workDate: string;
  clockInAt: string;
  clockOutAt: string;
  reason: string;
  status: "menunggu" | "disetujui" | "ditolak";
}

export async function getCorrectionsByIds(ids: readonly string[]): Promise<CorrectionRequest[]> {
  if (ids.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("attendance_corrections")
    .select(
      "id, user_id, work_date, clock_out_at, reason, status, record:attendance_records!attendance_corrections_record_id_fkey(clock_in_at)",
    )
    .in("id", [...ids])
    .order("created_at");
  if (error) throw new Error(`Koreksi gagal dimuat: ${error.message}`);
  const { data: people } = await admin
    .from("profiles")
    .select("id, full_name, email")
    .in("id", [...new Set(data.map((row) => row.user_id))]);
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name || row.email]));
  return data.map((row) => ({
    id: row.id,
    userName: nameOf.get(row.user_id) ?? "Karyawan",
    workDate: row.work_date,
    clockInAt: row.record.clock_in_at,
    clockOutAt: row.clock_out_at,
    reason: row.reason,
    status: row.status,
  }));
}

export interface WorkLocation {
  id: string;
  name: string;
  kind: "kantor" | "proyek";
  projectId: string | null;
  projectName: string | null;
  lat: number;
  lng: number;
  radiusM: number;
  isActive: boolean;
}

export async function listWorkLocations(): Promise<WorkLocation[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_locations")
    .select("id, name, kind, project_id, lat, lng, radius_m, is_active, projects(name)")
    .is("deleted_at", null)
    .order("is_active", { ascending: false })
    .order("name");
  if (error) throw new Error(`Gagal memuat titik absensi: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    projectId: row.project_id,
    projectName: row.projects?.name ?? null,
    lat: row.lat,
    lng: row.lng,
    radiusM: row.radius_m,
    isActive: row.is_active,
  }));
}

export interface ProjectOption {
  id: string;
  name: string;
}

export async function listProjectOptions(): Promise<ProjectOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .is("deleted_at", null)
    .order("sort_order");
  return data ?? [];
}

export interface WorkSchedule {
  id: string;
  scope: "perusahaan" | "lokasi" | "karyawan" | "role";
  targetId: string | null;
  role: AppRole | null;
  targetName: string | null;
  startTime: string;
  endTime: string;
  workdays: number[];
  lateToleranceMin: number;
}

export async function listWorkSchedules(): Promise<WorkSchedule[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("work_schedules")
    .select(
      "id, scope, work_location_id, user_id, role, start_time, end_time, workdays, late_tolerance_min, work_locations(name), profiles(full_name)",
    )
    .order("scope");
  if (error) throw new Error(`Gagal memuat jam kerja: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    scope: row.scope,
    targetId: row.work_location_id ?? row.user_id,
    targetName:
      row.work_locations?.name ??
      row.profiles?.full_name ??
      (row.role ? ROLE_LABELS[row.role] : null),
    role: row.role,
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time.slice(0, 5),
    workdays: row.workdays,
    lateToleranceMin: row.late_tolerance_min,
  }));
}

export interface EmployeeOption {
  id: string;
  name: string;
}

export async function listEmployeeOptions(): Promise<EmployeeOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, user_roles(role)")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("full_name");
  return (data ?? [])
    .filter((row) => {
      const roles = row.user_roles.map((item) => item.role);
      return !roles.includes("owner") && hasPortalRole(roles);
    })
    .map((row) => ({ id: row.id, name: row.full_name || row.email }));
}

export interface WorkReport {
  content: string;
  attachments: { path: string; name: string; type: string; size: number }[];
  updatedAt: string;
}

export async function getMyWorkReports(
  userId: string,
): Promise<{ rencana: WorkReport | null; hasil: WorkReport | null }> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("work_reports")
    .select("kind, content, attachments, updated_at")
    .eq("user_id", userId)
    .eq("work_date", todayWib());
  const pick = (kind: "rencana" | "hasil"): WorkReport | null => {
    const row = (data ?? []).find((item) => item.kind === kind);
    return row
      ? {
          content: row.content,
          attachments: row.attachments as unknown as WorkReport["attachments"],
          updatedAt: row.updated_at,
        }
      : null;
  };
  return { rencana: pick("rencana"), hasil: pick("hasil") };
}

export interface DayOff {
  leave: { id: string; typeName: string; half: "pagi" | "siang" | null } | null;
  holiday: string | null;
  overtime: { id: string; startsAt: string; endsAt: string } | null;
}

export async function getMyDayOff(userId: string): Promise<DayOff> {
  const supabase = await createSupabaseServerClient();
  const date = todayWib();
  const [leave, holiday, overtime] = await Promise.all([
    supabase
      .from("leave_requests")
      .select("id, type_name, half")
      .eq("user_id", userId)
      .eq("status", "disetujui")
      .lte("starts_on", date)
      .gte("ends_on", date)
      .order("half", { nullsFirst: true })
      .limit(1)
      .maybeSingle(),
    supabase.from("public_holidays").select("name").eq("holiday_on", date).maybeSingle(),
    supabase
      .from("overtime_requests")
      .select("id, starts_at, ends_at")
      .eq("user_id", userId)
      .eq("status", "disetujui")
      .eq("work_date", date)
      .order("starts_at")
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    leave: leave.data
      ? { id: leave.data.id, typeName: leave.data.type_name, half: leave.data.half }
      : null,
    holiday: holiday.data?.name ?? null,
    overtime: overtime.data
      ? { id: overtime.data.id, startsAt: overtime.data.starts_at, endsAt: overtime.data.ends_at }
      : null,
  };
}

export interface OverviewAttachment {
  name: string;
  type: string;
  size: number;
  url: string | null;
}

export interface OverviewReport {
  content: string;
  updatedAt: string;
  attachments: OverviewAttachment[];
}

export interface OverviewEmployee {
  id: string;
  name: string;
  day:
    | (AttendanceDay & { selfieIn: string | null; selfieOut: string | null; outside: boolean })
    | null;
  rencana: OverviewReport | null;
  hasil: OverviewReport | null;
  scheduled: boolean;
  leave: { typeName: string; half: "pagi" | "siang" | null } | null;
}

export interface OverviewException {
  id: string;
  userName: string;
  kind: "masuk" | "pulang";
  workDate: string;
  requestedAt: string;
  nearestName: string | null;
  nearestDistanceM: number | null;
  reason: string;
  cause: "di_luar_lokasi" | "wajah_tidak_cocok";
  photoUrl: string | null;
  status: "menunggu" | "disetujui" | "ditolak";
  decidedAt: string | null;
  decisionNote: string | null;
  signerName: string | null;
  verifyCode: string | null;
}

export interface AttendanceOverview {
  date: string;
  holiday: string | null;
  employees: OverviewEmployee[];
  pending: OverviewException[];
  decided: OverviewException[];
  summary: {
    total: number;
    present: number;
    late: number;
    absent: number;
    off: number;
    leave: number;
    pending: number;
  };
}

const SIGNED_URL_SECONDS = 10 * 60;

const EXCEPTION_SELECT =
  "id, user_id, kind, work_date, requested_at, nearest_distance_m, reason, cause, photo_path, status, decided_at, decision_note, nearest:work_locations!attendance_exceptions_nearest_location_id_fkey(name)";

type ExceptionRow = {
  id: string;
  user_id: string;
  kind: "masuk" | "pulang";
  work_date: string;
  requested_at: string;
  nearest_distance_m: number | null;
  reason: string;
  cause: string;
  photo_path: string;
  status: "menunggu" | "disetujui" | "ditolak";
  decided_at: string | null;
  decision_note: string | null;
  nearest: { name: string } | null;
};

type OverviewRecordRow = RecordRow & {
  user_id: string;
  clock_in_photo_path: string;
  clock_out_photo_path: string | null;
  clock_in_exception_id: string | null;
  clock_out_exception_id: string | null;
};

type StoredAttachment = { path: string; name: string; type: string; size: number };

async function signedUrls(bucket: string, paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(unique, SIGNED_URL_SECONDS);
  return new Map(
    (data ?? []).flatMap((item) =>
      item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [],
    ),
  );
}

export async function getAttendanceOverview(date: string): Promise<AttendanceOverview> {
  const supabase = await createSupabaseServerClient();
  const [people, records, reports, pendingRows, decidedRows, schedule, leaves, holiday] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, user_roles(role, is_primary)")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("full_name"),
      supabase
        .from("attendance_records")
        .select(
          RECORD_SELECT +
            ", user_id, clock_in_photo_path, clock_out_photo_path, clock_in_exception_id, clock_out_exception_id",
        )
        .eq("work_date", date),
      supabase
        .from("work_reports")
        .select("user_id, kind, content, attachments, updated_at")
        .eq("work_date", date),
      supabase
        .from("attendance_exceptions")
        .select(EXCEPTION_SELECT)
        .eq("status", "menunggu")
        .order("requested_at"),
      supabase
        .from("attendance_exceptions")
        .select(EXCEPTION_SELECT)
        .eq("work_date", date)
        .neq("status", "menunggu")
        .order("decided_at", { ascending: false }),
      supabase.from("work_schedules").select("scope, user_id, role, workdays"),
      supabase
        .from("leave_requests")
        .select("user_id, type_name, half")
        .eq("status", "disetujui")
        .lte("starts_on", date)
        .gte("ends_on", date),
      supabase.from("public_holidays").select("name").eq("holiday_on", date).maybeSingle(),
    ]);
  if (people.error) throw new Error(`Gagal memuat karyawan: ${people.error.message}`);
  if (leaves.error) throw new Error(`Gagal memuat cuti: ${leaves.error.message}`);
  const leaveOf = new Map(leaves.data.map((row) => [row.user_id, row]));
  const holidayName = holiday.data?.name ?? null;
  if (records.error) throw new Error(`Gagal memuat absensi: ${records.error.message}`);

  const staff = people.data.filter((row) => mustAttend(row.user_roles.map((item) => item.role)));
  const rules: ScheduleRule[] = (schedule.data ?? []).map((row) => ({
    scope: row.scope,
    userId: row.user_id,
    role: row.role,
    workdays: row.workdays,
  }));
  const weekday = isoWeekday(date);
  const worksToday = (person: (typeof staff)[number]) =>
    workdaysFor(
      {
        id: person.id,
        roles: person.user_roles.map((item) => ({ role: item.role, isPrimary: item.is_primary })),
      },
      rules,
    ).includes(weekday);
  const recordRows = records.data as unknown as OverviewRecordRow[];
  const reportRows = (reports.data ?? []).map((row) => ({
    ...row,
    attachments: row.attachments as unknown as StoredAttachment[],
  }));
  const pendingList = (pendingRows.data ?? []) as unknown as ExceptionRow[];
  const decidedList = (decidedRows.data ?? []) as unknown as ExceptionRow[];

  const [selfies, files, stamps] = await Promise.all([
    signedUrls("attendance-photos", [
      ...recordRows.flatMap((row) => [row.clock_in_photo_path, row.clock_out_photo_path ?? ""]),
      ...[...pendingList, ...decidedList].map((row) => row.photo_path),
    ]),
    signedUrls(
      "work-attachments",
      reportRows.flatMap((row) => row.attachments.map((item) => item.path)),
    ),
    decidedList.length > 0
      ? supabase
          .from("approval_stamps")
          .select("doc_id, signer_name, verify_code")
          .eq("doc_type", "absen_luar_lokasi")
          .in(
            "doc_id",
            decidedList.map((row) => row.id),
          )
      : Promise.resolve({ data: [] }),
  ]);
  const stampOf = new Map((stamps.data ?? []).map((row) => [row.doc_id, row]));
  const nameOf = new Map(people.data.map((row) => [row.id, row.full_name || row.email]));

  const toReport = (userId: string, kind: "rencana" | "hasil"): OverviewReport | null => {
    const row = reportRows.find((item) => item.user_id === userId && item.kind === kind);
    return row
      ? {
          content: row.content,
          updatedAt: row.updated_at,
          attachments: row.attachments.map((item) => ({
            name: item.name,
            type: item.type,
            size: item.size,
            url: files.get(item.path) ?? null,
          })),
        }
      : null;
  };

  const toException = (row: ExceptionRow): OverviewException => {
    const stamp = stampOf.get(row.id);
    return {
      id: row.id,
      userName: nameOf.get(row.user_id) ?? "Karyawan",
      kind: row.kind,
      workDate: row.work_date,
      requestedAt: row.requested_at,
      nearestName: row.nearest?.name ?? null,
      nearestDistanceM: row.nearest_distance_m,
      reason: row.reason,
      cause: row.cause === "wajah_tidak_cocok" ? "wajah_tidak_cocok" : "di_luar_lokasi",
      photoUrl: selfies.get(row.photo_path) ?? null,
      status: row.status,
      decidedAt: row.decided_at,
      decisionNote: row.decision_note,
      signerName: stamp?.signer_name ?? null,
      verifyCode: stamp?.verify_code ?? null,
    };
  };

  const employees: OverviewEmployee[] = staff.map((person) => {
    const record = recordRows.find((row) => row.user_id === person.id);
    const leave = leaveOf.get(person.id);
    return {
      id: person.id,
      name: person.full_name || person.email,
      day: record
        ? {
            ...toDay(record),
            selfieIn: selfies.get(record.clock_in_photo_path) ?? null,
            selfieOut: record.clock_out_photo_path
              ? (selfies.get(record.clock_out_photo_path) ?? null)
              : null,
            outside: Boolean(record.clock_in_exception_id ?? record.clock_out_exception_id),
          }
        : null,
      rencana: toReport(person.id, "rencana"),
      hasil: toReport(person.id, "hasil"),
      scheduled: !holidayName && worksToday(person) && !(leave && leave.half === null),
      leave: leave ? { typeName: leave.type_name, half: leave.half } : null,
    };
  });
  const pending = pendingList.map(toException);
  const expected = employees.filter((item) => item.scheduled);
  return {
    date,
    holiday: holidayName,
    employees,
    pending,
    decided: decidedList.map(toException),
    summary: {
      total: expected.length,
      present: employees.filter((item) => item.day).length,
      late: employees.filter((item) => (item.day?.lateMinutes ?? 0) > 0).length,
      absent: expected.filter((item) => !item.day).length,
      off: employees.filter((item) => !item.scheduled && !item.day && item.leave?.half !== null)
        .length,
      leave: employees.filter((item) => item.leave?.half === null && !item.day).length,
      pending: pending.length,
    },
  };
}

export interface AttendanceTrendDay {
  date: string;
  workday: boolean;
  onTime: number;
  late: number;
  absent: number;
  leave: number;
  reportsComplete: number | null;
}

function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isoWeekday(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export async function getAttendanceTrend(days = 14): Promise<AttendanceTrendDay[]> {
  const supabase = await createSupabaseServerClient();
  const end = todayWib();
  const { data: first } = await supabase
    .from("attendance_records")
    .select("work_date")
    .order("work_date")
    .limit(1)
    .maybeSingle();
  const windowStart = addDays(end, -(days - 1));
  const start =
    first && first.work_date > windowStart ? first.work_date : first ? windowStart : end;
  const span = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  const [people, records, reports, schedule, leaves, holidays] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, created_at, user_roles(role, is_primary)")
      .eq("is_active", true)
      .is("deleted_at", null),
    supabase
      .from("attendance_records")
      .select("user_id, work_date, late_minutes")
      .gte("work_date", start)
      .lte("work_date", end),
    supabase
      .from("work_reports")
      .select("user_id, work_date, kind")
      .gte("work_date", start)
      .lte("work_date", end),
    supabase.from("work_schedules").select("scope, user_id, role, workdays"),
    supabase
      .from("leave_requests")
      .select("user_id, starts_on, ends_on")
      .eq("status", "disetujui")
      .is("half", null)
      .lte("starts_on", end)
      .gte("ends_on", start),
    supabase
      .from("public_holidays")
      .select("holiday_on")
      .gte("holiday_on", start)
      .lte("holiday_on", end),
  ]);
  if (records.error) throw new Error(`Gagal memuat tren absensi: ${records.error.message}`);
  const holidayDates = new Set((holidays.data ?? []).map((row) => row.holiday_on));
  const staff = (people.data ?? []).filter((row) =>
    mustAttend(row.user_roles.map((item) => item.role)),
  );
  const staffIds = new Set(staff.map((row) => row.id));
  const rules: ScheduleRule[] = (schedule.data ?? []).map((row) => ({
    scope: row.scope,
    userId: row.user_id,
    role: row.role,
    workdays: row.workdays,
  }));
  const companyDays = new Set(
    rules.find((rule) => rule.scope === "perusahaan")?.workdays ?? [1, 2, 3, 4, 5, 6],
  );
  const staffDays = new Map(
    staff.map((row) => [
      row.id,
      new Set(
        workdaysFor(
          {
            id: row.id,
            roles: row.user_roles.map((item) => ({ role: item.role, isPrimary: item.is_primary })),
          },
          rules,
        ),
      ),
    ]),
  );
  const filed = new Set(
    (reports.data ?? []).map((row) => `${row.user_id}|${row.work_date}|${row.kind}`),
  );

  return Array.from({ length: span }, (_, index) => {
    const date = addDays(start, index);
    const present = records.data.filter(
      (row) => row.work_date === date && staffIds.has(row.user_id),
    );
    const late = present.filter((row) => row.late_minutes > 0).length;
    const weekday = isoWeekday(date);
    const presentIds = new Set(present.map((row) => row.user_id));
    const holiday = holidayDates.has(date);
    const away = new Set(
      (leaves.data ?? [])
        .filter((row) => row.starts_on <= date && row.ends_on >= date)
        .map((row) => row.user_id),
    );
    const scheduled = holiday
      ? []
      : staff.filter(
          (row) =>
            todayWib(new Date(row.created_at)) <= date &&
            Boolean(staffDays.get(row.id)?.has(weekday)),
        );
    const expected = scheduled.filter((row) => !away.has(row.id) || presentIds.has(row.id));
    const workday = !holiday && (scheduled.length > 0 || companyDays.has(weekday));
    const complete = present.filter(
      (row) =>
        filed.has(`${row.user_id}|${date}|rencana`) && filed.has(`${row.user_id}|${date}|hasil`),
    ).length;
    return {
      date,
      workday,
      onTime: present.length - late,
      late,
      absent: expected.filter((row) => !presentIds.has(row.id)).length,
      leave: scheduled.filter((row) => away.has(row.id) && !presentIds.has(row.id)).length,
      reportsComplete: present.length > 0 ? Math.round((complete / present.length) * 100) : null,
    };
  });
}

export async function getExceptionsByIds(ids: readonly string[]): Promise<OverviewException[]> {
  if (ids.length === 0) return [];
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("attendance_exceptions")
    .select(EXCEPTION_SELECT)
    .in("id", [...ids])
    .order("requested_at");
  if (error) throw new Error(`Pengajuan gagal dimuat: ${error.message}`);
  const rows = data as unknown as ExceptionRow[];
  const [{ data: people }, { data: photos }] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...new Set(rows.map((row) => row.user_id))]),
    admin.storage
      .from("attendance-photos")
      .createSignedUrls([...new Set(rows.map((row) => row.photo_path))], SIGNED_URL_SECONDS),
  ]);
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name || row.email]));
  const photoOf = new Map(
    (photos ?? []).flatMap((item) =>
      item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [],
    ),
  );
  return rows.map((row) => ({
    id: row.id,
    userName: nameOf.get(row.user_id) ?? "Karyawan",
    kind: row.kind,
    workDate: row.work_date,
    requestedAt: row.requested_at,
    nearestName: row.nearest?.name ?? null,
    nearestDistanceM: row.nearest_distance_m,
    reason: row.reason,
    cause: row.cause === "wajah_tidak_cocok" ? "wajah_tidak_cocok" : "di_luar_lokasi",
    photoUrl: photoOf.get(row.photo_path) ?? null,
    status: row.status,
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    signerName: null,
    verifyCode: null,
  }));
}

export interface FlexibleLocationRow {
  id: string;
  name: string;
  roles: string;
  flexible: boolean;
}

export async function listFlexibleLocation(): Promise<FlexibleLocationRow[]> {
  const supabase = await createSupabaseServerClient();
  const [people, settings] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, user_roles(role)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("attendance_user_settings").select("user_id, flexible_location"),
  ]);
  if (people.error) throw new Error(`Gagal memuat karyawan: ${people.error.message}`);
  const flexibleOf = new Map(
    (settings.data ?? []).map((row) => [row.user_id, row.flexible_location]),
  );
  return people.data
    .filter((row) => mustAttend(row.user_roles.map((item) => item.role)))
    .map((row) => ({
      id: row.id,
      name: row.full_name || row.email,
      roles: row.user_roles.map((item) => ROLE_LABELS[item.role]).join(", "),
      flexible: flexibleOf.get(row.id) ?? false,
    }));
}
