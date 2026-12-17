import "server-only";
import type { EmploymentStatus } from "@/config/hr";
import type { ApplicationStatus, InterviewMode, InterviewResult } from "@/config/recruitment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface RecruitmentInterview {
  id: string;
  round: number;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  location: string;
  interviewerId: string;
  interviewerName: string;
  score: number | null;
  result: InterviewResult | null;
  notes: string | null;
  cancelled: boolean;
}

export interface RecruitmentEvent {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  note: string | null;
  emailed: boolean;
  actorName: string | null;
  createdAt: string;
}

export interface RecruitmentOffer {
  id: string;
  number: string;
  positionTitle: string;
  department: string | null;
  employmentStatus: EmploymentStatus;
  startOn: string;
  endsOn: string | null;
  monthlySalary: number;
  validUntil: string;
  notes: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface RecruitmentApplication {
  id: string;
  careerId: string;
  careerTitle: string;
  fullName: string;
  email: string;
  phone: string;
  coverNote: string | null;
  status: ApplicationStatus;
  createdAt: string;
  stageChangedAt: string;
  hiredUserId: string | null;
  interviews: RecruitmentInterview[];
  events: RecruitmentEvent[];
  offer: RecruitmentOffer | null;
}

export interface RecruitmentBoard {
  careers: { id: string; title: string }[];
  applications: RecruitmentApplication[];
  interviewers: { id: string; name: string }[];
}

function fail(label: string, error: { message: string } | null): void {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

export async function getRecruitmentBoard(): Promise<RecruitmentBoard> {
  const supabase = await createSupabaseServerClient();
  const [careers, applications, interviews, events, offers, people, roles] = await Promise.all([
    supabase.from("careers").select("id, title").is("deleted_at", null).order("title"),
    supabase
      .from("job_applications")
      .select(
        "id, career_id, full_name, email, phone, cover_note, status, created_at, stage_changed_at, hired_user_id",
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("job_interviews")
      .select(
        "id, application_id, round, scheduled_at, duration_minutes, mode, location, interviewer_id, score, result, notes, cancelled_at",
      )
      .order("round"),
    supabase
      .from("job_application_events")
      .select("id, application_id, from_status, to_status, note, emailed, created_by, created_at")
      .order("created_at"),
    supabase
      .from("job_offers")
      .select(
        "id, application_id, number, position_title, department, employment_status, start_on, ends_on, monthly_salary, valid_until, notes, sent_at, created_at",
      ),
    supabase
      .from("profiles")
      .select("id, full_name, is_active")
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  fail("Lowongan", careers.error);
  fail("Lamaran", applications.error);
  fail("Wawancara", interviews.error);
  fail("Riwayat lamaran", events.error);
  fail("Offering letter", offers.error);
  fail("Karyawan", people.error);
  fail("Role", roles.error);
  const nameOf = new Map((people.data ?? []).map((row) => [row.id, row.full_name]));
  const staff = new Set(
    (roles.data ?? [])
      .filter((row) => row.role !== "cms" && row.role !== "agen")
      .map((row) => row.user_id),
  );
  const titleOf = new Map((careers.data ?? []).map((row) => [row.id, row.title]));
  const group = <T extends { application_id: string }>(rows: T[] | null) => {
    const map = new Map<string, T[]>();
    for (const row of rows ?? [])
      map.set(row.application_id, [...(map.get(row.application_id) ?? []), row]);
    return map;
  };
  const interviewsOf = group(interviews.data);
  const eventsOf = group(events.data);
  const offerOf = new Map((offers.data ?? []).map((row) => [row.application_id, row]));
  return {
    careers: careers.data ?? [],
    interviewers: (people.data ?? [])
      .filter((row) => row.is_active && staff.has(row.id))
      .map((row) => ({ id: row.id, name: row.full_name })),
    applications: (applications.data ?? []).map((row) => {
      const offer = offerOf.get(row.id);
      return {
        id: row.id,
        careerId: row.career_id,
        careerTitle: titleOf.get(row.career_id) ?? "Lowongan dihapus",
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        coverNote: row.cover_note,
        status: row.status,
        createdAt: row.created_at,
        stageChangedAt: row.stage_changed_at,
        hiredUserId: row.hired_user_id,
        interviews: (interviewsOf.get(row.id) ?? []).map((item) => ({
          id: item.id,
          round: item.round,
          scheduledAt: item.scheduled_at,
          durationMinutes: item.duration_minutes,
          mode: item.mode,
          location: item.location,
          interviewerId: item.interviewer_id,
          interviewerName: nameOf.get(item.interviewer_id) ?? "",
          score: item.score,
          result: item.result,
          notes: item.notes,
          cancelled: item.cancelled_at !== null,
        })),
        events: (eventsOf.get(row.id) ?? []).map((item) => ({
          id: item.id,
          fromStatus: item.from_status,
          toStatus: item.to_status,
          note: item.note,
          emailed: item.emailed,
          actorName: item.created_by ? (nameOf.get(item.created_by) ?? null) : null,
          createdAt: item.created_at,
        })),
        offer: offer
          ? {
              id: offer.id,
              number: offer.number,
              positionTitle: offer.position_title,
              department: offer.department,
              employmentStatus: offer.employment_status,
              startOn: offer.start_on,
              endsOn: offer.ends_on,
              monthlySalary: offer.monthly_salary,
              validUntil: offer.valid_until,
              notes: offer.notes,
              sentAt: offer.sent_at,
              createdAt: offer.created_at,
            }
          : null,
      };
    }),
  };
}

export interface MyInterview {
  id: string;
  applicationId: string;
  round: number;
  scheduledAt: string;
  durationMinutes: number;
  mode: InterviewMode;
  location: string;
  score: number | null;
  result: InterviewResult | null;
  notes: string | null;
  candidateName: string;
  careerTitle: string;
}

export async function listMyInterviews(userId: string): Promise<MyInterview[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("job_interviews")
    .select(
      "id, application_id, round, scheduled_at, duration_minutes, mode, location, score, result, notes",
    )
    .eq("interviewer_id", userId)
    .is("cancelled_at", null)
    .order("scheduled_at", { ascending: false })
    .limit(200);
  fail("Wawancara", error);
  const ids = [...new Set((data ?? []).map((row) => row.application_id))];
  const { data: applications, error: applicationError } = ids.length
    ? await supabase.from("job_applications").select("id, full_name, career_id").in("id", ids)
    : { data: [], error: null };
  fail("Pelamar", applicationError);
  const careerIds = [...new Set((applications ?? []).map((row) => row.career_id))];
  const { data: careers } = careerIds.length
    ? await supabase.from("careers").select("id, title").in("id", careerIds)
    : { data: [] };
  const titleOf = new Map((careers ?? []).map((row) => [row.id, row.title]));
  const applicationOf = new Map((applications ?? []).map((row) => [row.id, row]));
  return (data ?? []).flatMap((row) => {
    const application = applicationOf.get(row.application_id);
    if (!application) return [];
    return [
      {
        id: row.id,
        applicationId: row.application_id,
        round: row.round,
        scheduledAt: row.scheduled_at,
        durationMinutes: row.duration_minutes,
        mode: row.mode,
        location: row.location,
        score: row.score,
        result: row.result,
        notes: row.notes,
        candidateName: application.full_name,
        careerTitle: titleOf.get(application.career_id) ?? "",
      },
    ];
  });
}

export async function applicationCvUrl(applicationId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("job_applications")
    .select("cv_path")
    .eq("id", applicationId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await supabase.storage
    .from("job-applications")
    .createSignedUrl(data.cv_path, 5 * 60);
  return signed?.signedUrl ?? null;
}
