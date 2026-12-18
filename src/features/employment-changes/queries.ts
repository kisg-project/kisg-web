import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ChangeStamp, EmploymentChange } from "./types";
import { isOpenChange } from "./utils";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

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
    (stamp): ChangeStamp | null =>
      stamp && {
        signerName: stamp.signer_name,
        signerRole: stamp.signer_role,
        signedAt: stamp.signed_at,
        verifyCode: stamp.verify_code,
      },
  );

export interface ChangeCandidate {
  userId: string;
  name: string;
  nip: string;
  positionId: string | null;
  position: string | null;
  positionLevel: number | null;
  locationId: string | null;
  location: string | null;
  managerId: string | null;
  manager: string | null;
  baseSalary: number | null;
  allowance: number | null;
  hasOpen: boolean;
}

export interface ChangeOption {
  value: string;
  label: string;
  level?: number;
}

export interface ChangeBoard {
  canManage: boolean;
  changes: EmploymentChange[];
  candidates: ChangeCandidate[];
  positions: ChangeOption[];
  locations: ChangeOption[];
  managers: ChangeOption[];
}

async function loadChanges(
  supabase: Client,
  filter: { userId?: string; ids?: readonly string[] } = {},
): Promise<EmploymentChange[]> {
  let query = supabase
    .from("employment_changes")
    .select("id")
    .order("effective_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter.userId) query = query.eq("user_id", filter.userId);
  if (filter.ids) query = query.in("id", [...filter.ids]);
  const { data: rows, error } = await query;
  fail("Mutasi karyawan", error);
  const ids = (rows ?? []).map((row) => row.id);
  if (ids.length === 0) return [];
  const { data, error: detailError } = await supabase.rpc("employment_change_details", {
    p_ids: ids,
  });
  fail("Detail mutasi", detailError);
  const detailOf = new Map((data ?? []).map((row) => [row.id, row] as const));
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
        kind: row.kind,
        status: row.status,
        effectiveOn: row.effective_on,
        reason: row.reason,
        note: row.note,
        changePosition: row.change_position,
        changeLocation: row.change_location,
        changeManager: row.change_manager,
        changeSalary: row.change_salary,
        fromPosition: row.from_position,
        toPosition: row.to_position,
        fromLocation: row.from_location,
        toLocation: row.to_location,
        fromManager: row.from_manager,
        toManager: row.to_manager,
        fromBaseSalary: row.from_base_salary,
        fromAllowance: row.from_allowance,
        toBaseSalary: row.to_base_salary,
        toAllowance: row.to_allowance,
        toPositionId: row.to_position_id,
        toLocationId: row.to_location_id,
        toManagerId: row.to_manager_id,
        submittedByName: row.submitted_by_name,
        decisionNote: row.decision_note,
        cancelNote: row.cancel_note,
        companyStamp: stampSchema.parse(row.company_stamp ?? null),
      },
    ];
  });
}

export async function getChangeBoard(viewer: {
  id: string;
  canManage: boolean;
}): Promise<ChangeBoard> {
  const supabase = await createSupabaseServerClient();
  const changes = await loadChanges(supabase);
  if (!viewer.canManage) {
    return {
      canManage: false,
      changes: changes.filter((item) => item.userId !== viewer.id),
      candidates: [],
      positions: [],
      locations: [],
      managers: [],
    };
  }
  const [candidates, positions, locations, managers] = await Promise.all([
    supabase.rpc("change_candidates"),
    supabase
      .from("positions")
      .select("id, title, level, default_role, parent_id")
      .eq("is_active", true)
      .is("deleted_at", null)
      .not("parent_id", "is", null)
      .order("level")
      .order("sort_order"),
    supabase
      .from("work_locations")
      .select("id, name")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name"),
    createSupabaseAdminClient()
      .from("employee_profiles")
      .select(
        "user_id, profiles!employee_profiles_user_id_fkey(full_name, email, is_active, deleted_at)",
      ),
  ]);
  fail("Karyawan", candidates.error);
  fail("Jabatan", positions.error);
  fail("Lokasi kerja", locations.error);
  fail("Atasan", managers.error);
  const open = new Set(
    changes.filter((item) => isOpenChange(item.status)).map((item) => item.userId),
  );
  return {
    canManage: true,
    changes,
    candidates: (candidates.data ?? [])
      .filter((row) => row.user_id !== viewer.id)
      .map((row) => ({
        userId: row.user_id,
        name: row.full_name,
        nip: row.nip,
        positionId: row.position_id,
        position: row.position_title,
        positionLevel: row.position_level,
        locationId: row.location_id,
        location: row.location_name,
        managerId: row.manager_id,
        manager: row.manager_name,
        baseSalary: row.base_salary,
        allowance: row.fixed_allowance,
        hasOpen: open.has(row.user_id),
      })),
    positions: (positions.data ?? [])
      .filter((row) => row.default_role !== "owner")
      .map((row) => ({ value: row.id, label: row.title, level: row.level })),
    locations: (locations.data ?? []).map((row) => ({ value: row.id, label: row.name })),
    managers: (managers.data ?? [])
      .flatMap((row) =>
        row.profiles.is_active && !row.profiles.deleted_at
          ? [{ value: row.user_id, label: row.profiles.full_name || row.profiles.email }]
          : [],
      )
      .sort((a, b) => a.label.localeCompare(b.label, "id")),
  };
}

export async function listChangesOf(userId: string): Promise<EmploymentChange[]> {
  const supabase = await createSupabaseServerClient();
  return loadChanges(supabase, { userId });
}

export async function getChangesByIds(ids: readonly string[]): Promise<EmploymentChange[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  return loadChanges(supabase, { ids });
}
