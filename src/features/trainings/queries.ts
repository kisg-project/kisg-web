import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { TrainingBoard, TrainingParticipant, TrainingRequest } from "./types";

const REQUEST_FIELDS =
  "id, number, user_id, title, kind, organizer, location, starts_on, ends_on, cost, reason, status, decision_note, program_id, created_at, requester:profiles!training_requests_user_id_fkey(full_name)";

type RequestRow = {
  id: string;
  number: string;
  user_id: string;
  title: string;
  kind: TrainingRequest["kind"];
  organizer: string;
  location: string | null;
  starts_on: string;
  ends_on: string;
  cost: number;
  reason: string;
  status: TrainingRequest["status"];
  decision_note: string | null;
  program_id: string | null;
  created_at: string;
  requester: { full_name: string } | null;
};

function mapRequest(row: RequestRow): TrainingRequest {
  return {
    id: row.id,
    number: row.number,
    userId: row.user_id,
    fullName: row.requester?.full_name ?? "",
    title: row.title,
    kind: row.kind,
    organizer: row.organizer,
    location: row.location,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    cost: row.cost,
    reason: row.reason,
    status: row.status,
    decisionNote: row.decision_note,
    programId: row.program_id,
    createdAt: row.created_at,
  };
}

export async function getTrainingBoard({
  userId,
  canManage,
}: {
  userId: string;
  canManage: boolean;
}): Promise<TrainingBoard> {
  const supabase = await createSupabaseServerClient();
  const [programs, participants, requests, candidates, types] = await Promise.all([
    supabase
      .from("training_programs")
      .select(
        "id, title, kind, organizer, location, starts_on, ends_on, cost_per_person, description, certificate_type_id, status, status_note, request_id, certificate_type:certificate_types(name)",
      )
      .order("starts_on", { ascending: false })
      .limit(300),
    supabase
      .from("training_participants")
      .select(
        "id, program_id, user_id, attendance, result, score, note, certificate_document_id, person:profiles!training_participants_user_id_fkey(full_name)",
      ),
    supabase
      .from("training_requests")
      .select(REQUEST_FIELDS)
      .order("created_at", { ascending: false })
      .limit(300),
    canManage ? supabase.rpc("training_candidates") : Promise.resolve({ data: [], error: null }),
    canManage
      ? supabase.from("certificate_types").select("id, name").order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [programs, participants, requests, candidates, types]) {
    if (result.error) throw new Error(`Data pelatihan gagal dimuat: ${result.error.message}`);
  }
  const people: TrainingParticipant[] = (participants.data ?? []).map((row) => ({
    id: row.id,
    programId: row.program_id,
    userId: row.user_id,
    fullName: row.person.full_name,
    attendance: row.attendance,
    result: row.result,
    score: row.score,
    note: row.note,
    certificateDocumentId: row.certificate_document_id,
  }));
  return {
    viewerId: userId,
    canManage,
    programs: (programs.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      organizer: row.organizer,
      location: row.location,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      costPerPerson: row.cost_per_person,
      description: row.description,
      certificateTypeId: row.certificate_type_id,
      certificateTypeName: row.certificate_type?.name ?? null,
      status: row.status,
      statusNote: row.status_note,
      requestId: row.request_id,
      participants: people
        .filter((item) => item.programId === row.id)
        .toSorted((a, b) => a.fullName.localeCompare(b.fullName, "id")),
    })),
    requests: (requests.data ?? []).map(mapRequest),
    candidates: (candidates.data ?? []).map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      nip: row.nip,
      positionTitle: row.position_title,
    })),
    certificateTypes: types.data ?? [],
  };
}

export async function getTrainingRequestsByIds(ids: readonly string[]): Promise<TrainingRequest[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("training_requests")
    .select(REQUEST_FIELDS)
    .in("id", [...ids]);
  if (error) throw new Error(`Pengajuan pelatihan gagal dimuat: ${error.message}`);
  return data.map(mapRequest);
}
