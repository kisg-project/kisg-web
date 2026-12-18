import "server-only";
import { z } from "zod";
import { GRADES, ITEM_KINDS, REVIEW_STATUSES, SCORES, type Score } from "@/config/performance";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CompetencyTemplate,
  PerformanceCycle,
  PerformanceItem,
  PerformanceReview,
} from "./types";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Functions = Database["public"]["Functions"];
type ReviewRow = Functions["performance_review_list"]["Returns"][number];
type ItemRow = Functions["performance_review_items"]["Returns"][number];

const PAGE = 1000;
const ITEM_CHUNK = 40;

async function reviewRows(supabase: Client): Promise<ReviewRow[]> {
  const rows: ReviewRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .rpc("performance_review_list")
      .range(from, from + PAGE - 1);
    fail("Penilaian", error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const score = z
  .number()
  .nullable()
  .transform((value): Score | null => SCORES.find((item) => item === value) ?? null);
const decimal = z
  .union([z.number(), z.string()])
  .nullable()
  .transform((value) => (value === null ? null : Number(value)));
const competencyItems = z.array(
  z.object({ name: z.string(), description: z.string().nullable().optional() }),
);

export interface PositionOption {
  value: string;
  label: string;
}

export interface PerformanceBoard {
  reviews: PerformanceReview[];
  cycles: PerformanceCycle[];
  openCycle: PerformanceCycle | null;
  goalWeight: number;
  isHr: boolean;
  assessed: boolean;
  canTemplate: boolean;
  canWeight: boolean;
  templates: CompetencyTemplate[];
  positions: PositionOption[];
}

async function loadItems(supabase: Client, ids: string[]): Promise<Map<string, PerformanceItem[]>> {
  const byReview = new Map<string, PerformanceItem[]>();
  if (ids.length === 0) return byReview;
  const rows: ItemRow[] = [];
  for (let start = 0; start < ids.length; start += ITEM_CHUNK) {
    const { data, error } = await supabase.rpc("performance_review_items", {
      p_reviews: ids.slice(start, start + ITEM_CHUNK),
    });
    fail("Butir penilaian", error);
    rows.push(...(data ?? []));
  }
  for (const row of rows) {
    const list = byReview.get(row.review_id) ?? [];
    list.push({
      id: row.id,
      reviewId: row.review_id,
      kind: z.enum(ITEM_KINDS).parse(row.kind),
      title: row.title,
      description: row.description,
      weight: row.weight,
      selfScore: score.parse(row.self_score),
      selfNote: row.self_note,
      managerScore: score.parse(row.manager_score),
      managerNote: row.manager_note,
    });
    byReview.set(row.review_id, list);
  }
  return byReview;
}

export async function getPerformanceBoard(viewer: {
  isHr: boolean;
  assessed: boolean;
  canTemplate: boolean;
  canWeight: boolean;
}): Promise<PerformanceBoard> {
  const supabase = await createSupabaseServerClient();
  const [rows, cycles, settings] = await Promise.all([
    reviewRows(supabase),
    supabase
      .from("performance_cycles")
      .select("id, name, period_start, period_end, self_due, manager_due, goal_weight, status")
      .order("period_start", { ascending: false })
      .limit(8),
    supabase.from("performance_settings").select("goal_weight").maybeSingle(),
  ]);
  fail("Periode penilaian", cycles.error);
  fail("Bobot penilaian", settings.error);
  const items = await loadItems(
    supabase,
    rows.map((row) => row.id),
  );
  const reviews: PerformanceReview[] = rows.map((row) => ({
    id: row.id,
    cycleId: row.cycle_id,
    cycleName: row.cycle_name,
    cycleStatus: row.cycle_status,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    selfDue: row.self_due,
    managerDue: row.manager_due,
    goalWeight: row.goal_weight,
    userId: row.user_id,
    fullName: row.full_name,
    nip: row.nip || null,
    positionTitle: row.position_title,
    appraiserId: row.appraiser_id,
    appraiserName: row.appraiser_name,
    status: z.enum(REVIEW_STATUSES).parse(row.status),
    goalsSetAt: row.goals_set_at,
    selfSubmittedAt: row.self_submitted_at,
    managerSubmittedAt: row.manager_submitted_at,
    finalizedAt: row.finalized_at,
    acknowledgedAt: row.acknowledged_at,
    selfComment: row.self_comment,
    managerComment: row.manager_comment,
    hrNote: row.hr_note,
    employeeComment: row.employee_comment,
    goalScore: decimal.parse(row.goal_score),
    competencyScore: decimal.parse(row.competency_score),
    finalScore: decimal.parse(row.final_score),
    grade: z.enum(GRADES).nullable().parse(row.grade),
    isMine: row.is_mine,
    canAppraise: row.can_appraise,
    items: items.get(row.id) ?? [],
  }));
  const cycleList: PerformanceCycle[] = (cycles.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    selfDue: row.self_due,
    managerDue: row.manager_due,
    goalWeight: row.goal_weight,
    status: row.status,
  }));
  let templates: CompetencyTemplate[] = [];
  let positions: PositionOption[] = [];
  if (viewer.canTemplate) {
    const [templateRows, positionRows] = await Promise.all([
      supabase.from("competency_templates").select("position_id, items"),
      supabase.from("positions").select("id, title").is("deleted_at", null).order("title"),
    ]);
    fail("Template kompetensi", templateRows.error);
    fail("Jabatan", positionRows.error);
    positions = (positionRows.data ?? []).map((row) => ({ value: row.id, label: row.title }));
    const titles = new Map(positions.map((item) => [item.value, item.label]));
    templates = (templateRows.data ?? [])
      .map((row) => ({
        positionId: row.position_id,
        positionTitle: row.position_id ? (titles.get(row.position_id) ?? "Jabatan") : "Bawaan",
        items: competencyItems.parse(row.items).map((item) => ({
          name: item.name,
          description: item.description ?? "",
        })),
      }))
      .sort((a, b) =>
        a.positionId === null
          ? -1
          : b.positionId === null
            ? 1
            : a.positionTitle.localeCompare(b.positionTitle, "id"),
      );
  }
  return {
    reviews,
    cycles: cycleList,
    openCycle: cycleList.find((cycle) => cycle.status === "berjalan") ?? null,
    goalWeight: settings.data?.goal_weight ?? 60,
    isHr: viewer.isHr,
    assessed: viewer.assessed,
    canTemplate: viewer.canTemplate,
    canWeight: viewer.canWeight,
    templates,
    positions,
  };
}

export async function hrReviewerIds(exclude: readonly string[] = []): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("user_roles")
    .select("user_id, role")
    .in("role", ["hr_manager", "hr_staff", "owner"]);
  fail("Penerima HR", error);
  const ids = [...new Set((data ?? []).map((row) => row.user_id))];
  if (ids.length === 0) return [];
  const { data: people, error: peopleError } = await admin
    .from("profiles")
    .select("id")
    .in("id", ids)
    .eq("is_active", true)
    .is("deleted_at", null);
  fail("Penerima HR", peopleError);
  const active = new Set((people ?? []).map((row) => row.id));
  const rows = (data ?? []).filter((row) => active.has(row.user_id));
  const hr = rows.filter((row) => row.role !== "owner").map((row) => row.user_id);
  const pool = hr.length > 0 ? hr : rows.map((row) => row.user_id);
  return [...new Set(pool)].filter((id) => !exclude.includes(id));
}

export async function reviewHeader(reviewId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("performance_reviews")
    .select("id, user_id, appraiser_id, status, cycle_id")
    .eq("id", reviewId)
    .maybeSingle();
  fail("Penilaian", error);
  if (!data) return null;
  const [cycle, person] = await Promise.all([
    admin
      .from("performance_cycles")
      .select("name, self_due, manager_due")
      .eq("id", data.cycle_id)
      .maybeSingle(),
    admin.from("profiles").select("full_name, email").eq("id", data.user_id).maybeSingle(),
  ]);
  fail("Periode", cycle.error);
  fail("Karyawan", person.error);
  return {
    id: data.id,
    userId: data.user_id,
    appraiserId: data.appraiser_id,
    status: data.status,
    cycleName: cycle.data?.name ?? "penilaian",
    selfDue: cycle.data?.self_due ?? null,
    managerDue: cycle.data?.manager_due ?? null,
    name: person.data?.full_name || person.data?.email || "Karyawan",
  };
}

export async function cycleAppraisers(cycleId: string): Promise<{
  appraisers: string[];
  orphanCount: number;
  name: string;
}> {
  const admin = createSupabaseAdminClient();
  const cycle = await admin
    .from("performance_cycles")
    .select("name")
    .eq("id", cycleId)
    .maybeSingle();
  fail("Periode", cycle.error);
  const rows: { appraiser_id: string | null }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from("performance_reviews")
      .select("appraiser_id")
      .eq("cycle_id", cycleId)
      .order("id")
      .range(from, from + PAGE - 1);
    fail("Penilai", error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return {
    appraisers: [
      ...new Set(rows.map((row) => row.appraiser_id).filter((id): id is string => Boolean(id))),
    ],
    orphanCount: rows.filter((row) => !row.appraiser_id).length,
    name: cycle.data?.name ?? "penilaian",
  };
}
