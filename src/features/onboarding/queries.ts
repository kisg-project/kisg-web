import "server-only";
import {
  type ChecklistKind,
  type ChecklistParty,
  type ChecklistStatus,
  type ExitReason,
  type OffboardingReason,
} from "@/config/onboarding";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canToggleTask, managesChecklists, type Viewer } from "./utils";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

export interface ChecklistTask {
  id: string;
  title: string;
  description: string | null;
  party: ChecklistParty;
  dueOn: string | null;
  systemKey: string | null;
  doneAt: string | null;
  doneByName: string | null;
  note: string | null;
  canToggle: boolean;
}

export interface ExitInterview {
  reason: ExitReason;
  rating: number;
  wouldReturn: boolean;
  liked: string | null;
  improve: string | null;
  notes: string | null;
  filledByName: string | null;
  updatedAt: string;
}

export interface Checklist {
  id: string;
  userId: string;
  name: string;
  kind: ChecklistKind;
  status: ChecklistStatus;
  baseDate: string | null;
  reason: OffboardingReason | null;
  note: string | null;
  createdAt: string;
  completedAt: string | null;
  deactivatedAt: string | null;
  cancelNote: string | null;
  tasks: ChecklistTask[];
  exitInterview: ExitInterview | null;
}

export interface ChecklistTemplate {
  id: string;
  kind: ChecklistKind;
  title: string;
  description: string | null;
  party: ChecklistParty;
  dueDays: number;
  systemKey: string | null;
}

export interface ChecklistBoard {
  canManage: boolean;
  checklists: Checklist[];
  templates: ChecklistTemplate[];
  staff: { id: string; name: string }[];
}

async function loadChecklists(
  supabase: Client,
  viewer: Viewer,
  filter: { userId?: string; runningOnly?: boolean } = {},
): Promise<Checklist[]> {
  let query = supabase
    .from("hr_checklist_overview")
    .select(
      "id, user_id, kind, status, last_day, reason, note, created_at, completed_at, deactivated_at, cancel_note, base_date, manager_id",
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (filter.userId) query = query.eq("user_id", filter.userId);
  if (filter.runningOnly) query = query.eq("status", "berjalan");
  const { data: lists, error } = await query;
  fail("Checklist", error);
  const rows = lists ?? [];
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [tasks, people, exits] = await Promise.all([
    supabase
      .from("hr_checklist_task_list")
      .select(
        "id, checklist_id, title, description, party, due_days, due_on, system_key, done_at, done_by, note",
      )
      .in("checklist_id", ids)
      .order("due_days")
      .order("title"),
    supabase.from("profiles").select("id, full_name, email"),

    supabase
      .from("exit_interviews")
      .select(
        "checklist_id, reason, rating, would_return, liked, improve, notes, filled_by, updated_at",
      )
      .in("checklist_id", ids),
  ]);
  fail("Tugas checklist", tasks.error);
  fail("Karyawan", people.error);

  fail("Exit interview", exits.error);
  const nameOf = new Map(
    (people.data ?? []).map((row) => [row.id, row.full_name || row.email] as const),
  );

  const exitOf = new Map((exits.data ?? []).map((row) => [row.checklist_id, row] as const));
  const tasksOf = new Map<string, NonNullable<typeof tasks.data>>();
  for (const task of tasks.data ?? []) {
    const list = tasksOf.get(task.checklist_id) ?? [];
    list.push(task);
    tasksOf.set(task.checklist_id, list);
  }
  return rows.map((row) => {
    const subject = { userId: row.user_id, managerId: row.manager_id };
    const exit = exitOf.get(row.id);
    return {
      id: row.id,
      userId: row.user_id,
      name: nameOf.get(row.user_id) ?? "",
      kind: row.kind,
      status: row.status,
      baseDate: row.base_date,
      reason: row.reason,
      note: row.note,
      createdAt: row.created_at,
      completedAt: row.completed_at,
      deactivatedAt: row.deactivated_at,
      cancelNote: row.cancel_note,
      tasks: (tasksOf.get(row.id) ?? []).map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        party: task.party,
        dueOn: task.due_on,
        systemKey: task.system_key,
        doneAt: task.done_at,
        doneByName: task.done_by ? (nameOf.get(task.done_by) ?? null) : null,
        note: task.note,
        canToggle:
          row.status === "berjalan" &&
          canToggleTask({ party: task.party, systemKey: task.system_key }, subject, viewer),
      })),
      exitInterview: exit
        ? {
            reason: exit.reason,
            rating: exit.rating,
            wouldReturn: exit.would_return,
            liked: exit.liked,
            improve: exit.improve,
            notes: exit.notes,
            filledByName: exit.filled_by ? (nameOf.get(exit.filled_by) ?? null) : null,
            updatedAt: exit.updated_at,
          }
        : null,
    };
  });
}

export async function getChecklistBoard(viewer: Viewer): Promise<ChecklistBoard> {
  const supabase = await createSupabaseServerClient();
  const canManage = managesChecklists(viewer.roles);
  const all = await loadChecklists(supabase, viewer);
  if (!canManage) {
    const checklists = all.filter((item) => item.userId !== viewer.id);
    return { canManage, checklists, templates: [], staff: [] };
  }
  const checklists = all;
  const [templates, people, roles] = await Promise.all([
    supabase
      .from("hr_checklist_templates")
      .select("id, kind, title, description, party, due_days, system_key")
      .is("deleted_at", null)
      .order("due_days")
      .order("title"),
    supabase
      .from("profiles")
      .select("id, full_name, email, is_active")
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  fail("Template checklist", templates.error);
  fail("Karyawan", people.error);
  fail("Role", roles.error);
  const excluded = new Set<string>([viewer.id]);
  const employees = new Set<string>();
  for (const row of roles.data ?? []) {
    if (row.role === "owner") excluded.add(row.user_id);
    else if (row.role !== "cms" && row.role !== "agen") employees.add(row.user_id);
  }
  for (const list of checklists) {
    if (list.kind === "offboarding" && list.status === "berjalan") excluded.add(list.userId);
  }
  return {
    canManage,
    checklists,
    templates: (templates.data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      description: row.description,
      party: row.party,
      dueDays: row.due_days,
      systemKey: row.system_key,
    })),
    staff: (people.data ?? [])
      .filter((row) => row.is_active && employees.has(row.id) && !excluded.has(row.id))
      .map((row) => ({ id: row.id, name: row.full_name || row.email })),
  };
}

export async function listMyChecklists(viewer: Viewer): Promise<Checklist[]> {
  const supabase = await createSupabaseServerClient();
  return loadChecklists(supabase, viewer, { userId: viewer.id, runningOnly: true });
}
