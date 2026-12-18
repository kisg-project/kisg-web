import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WarningBoard, WarningLetter, WarningStamp } from "./types";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const DETAIL_CHUNK = 100;

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const stampSchema = z
  .object({
    signer_name: z.string(),
    signer_role: z.string(),
    signed_at: z.string(),
    verify_code: z.string(),
  })
  .nullable()
  .transform(
    (stamp): WarningStamp | null =>
      stamp && {
        signerName: stamp.signer_name,
        signerRole: stamp.signer_role,
        signedAt: stamp.signed_at,
        verifyCode: stamp.verify_code,
      },
  );

const evidenceSchema = z
  .array(z.object({ id: z.uuid(), mime: z.string(), size: z.number() }))
  .catch([]);

async function loadLetters(
  supabase: Client,
  filter: { userId?: string; ids?: readonly string[] } = {},
): Promise<WarningLetter[]> {
  let query = supabase
    .from("warning_letters")
    .select("id")
    .order("created_at", { ascending: false })
    .limit(500);
  if (filter.userId) query = query.eq("user_id", filter.userId);
  if (filter.ids) query = query.in("id", [...filter.ids]);
  const { data: rows, error } = await query;
  fail("Surat peringatan", error);
  const ids = (rows ?? []).map((row) => row.id);
  if (ids.length === 0) return [];
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += DETAIL_CHUNK) {
    chunks.push(ids.slice(start, start + DETAIL_CHUNK));
  }
  const results = await Promise.all(
    chunks.map((chunk) => supabase.rpc("warning_letter_details", { p_ids: chunk })),
  );
  const detailOf = new Map<string, NonNullable<(typeof results)[number]["data"]>[number]>();
  for (const result of results) {
    fail("Detail surat peringatan", result.error);
    for (const row of result.data ?? []) detailOf.set(row.id, row);
  }
  return ids.flatMap((id) => {
    const row = detailOf.get(id);
    if (!row) return [];
    return [
      {
        id: row.id,
        number: row.number,
        userId: row.user_id,
        fullName: row.full_name,
        nip: row.nip,
        position: row.position_title,
        level: row.level,
        suggestedLevel: row.suggested_level,
        violation: row.violation,
        chronology: row.chronology,
        incidentOn: row.incident_on,
        validMonths: row.valid_months,
        issuedOn: row.issued_on,
        validUntil: row.valid_until,
        status: row.status,
        createdBy: row.created_by,
        createdByName: row.created_by_name,
        submittedByName: row.submitted_by_name,
        decisionNote: row.decision_note,
        cancelNote: row.cancel_note,
        revokeNote: row.revoke_note,
        revokedAt: row.revoked_at,
        acknowledgedAt: row.acknowledged_at,
        employeeResponse: row.employee_response,
        refusedAt: row.refused_at,
        refusedNote: row.refused_note,
        companyStamp: stampSchema.parse(row.company_stamp ?? null),
        employeeStamp: stampSchema.parse(row.employee_stamp ?? null),
        evidence: evidenceSchema.parse(row.evidence),
      },
    ];
  });
}

export async function getWarningBoard(viewer: {
  id: string;
  isHr: boolean;
}): Promise<WarningBoard> {
  const supabase = await createSupabaseServerClient();
  const [letters, candidates] = await Promise.all([
    loadLetters(supabase),
    supabase.rpc("warning_candidates"),
  ]);
  fail("Karyawan", candidates.error);
  return {
    isHr: viewer.isHr,
    viewerId: viewer.id,
    letters: letters.filter((item) => item.userId !== viewer.id),
    candidates: (candidates.data ?? []).map((row) => ({
      userId: row.user_id,
      name: row.full_name,
      nip: row.nip,
      position: row.position_title,
      activeLevel: row.active_level,
      activeUntil: row.active_until,
      nextLevel: row.next_level,
      hasOpen: row.has_open,
    })),
  };
}

export async function listWarningsOf(userId: string): Promise<WarningLetter[]> {
  const supabase = await createSupabaseServerClient();
  return loadLetters(supabase, { userId });
}

export async function getWarningsByIds(ids: readonly string[]): Promise<WarningLetter[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  return loadLetters(supabase, { ids });
}
