import "server-only";
import {
  APPROVAL_DOC_TYPES,
  type ApprovalDocType,
  type ApprovalStepKind,
  type ApprovalTaskStatus,
} from "@/config/approvals";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ApprovalTaskView {
  id: string;
  docType: ApprovalDocType;
  docId: string;
  label: string;
  status: ApprovalTaskStatus;
  dueAt: string | null;
  createdAt: string;
  actedAt: string | null;
  note: string | null;
  requesterName: string;
  assigneeNames: string[];
  mine: boolean;
  overdue: boolean;
}

export interface ApprovalInbox {
  waiting: ApprovalTaskView[];
  others: ApprovalTaskView[];
  requested: ApprovalTaskView[];
  history: ApprovalTaskView[];
}

const TASK_SELECT =
  "id, doc_type, doc_id, requester_id, label, assignee_ids, status, due_at, created_at, acted_at, note";

interface TaskRow {
  id: string;
  doc_type: ApprovalDocType;
  doc_id: string;
  requester_id: string;
  label: string;
  assignee_ids: string[];
  status: ApprovalTaskStatus;
  due_at: string | null;
  created_at: string;
  acted_at: string | null;
  note: string | null;
}

export async function getApprovalInbox(userId: string, isOwner: boolean): Promise<ApprovalInbox> {
  const supabase = await createSupabaseServerClient();
  const [open, requested, history] = await Promise.all([
    supabase.from("approval_tasks").select(TASK_SELECT).eq("status", "menunggu").order("due_at"),
    supabase
      .from("approval_tasks")
      .select(TASK_SELECT)
      .eq("requester_id", userId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("approval_tasks")
      .select(TASK_SELECT)
      .eq("acted_by", userId)
      .order("acted_at", { ascending: false })
      .limit(20),
  ]);
  if (open.error) throw new Error(`Persetujuan gagal dimuat: ${open.error.message}`);
  const rows: TaskRow[] = [...open.data, ...(requested.data ?? []), ...(history.data ?? [])];
  const ids = [...new Set(rows.flatMap((row) => [row.requester_id, ...row.assignee_ids]))];
  const { data: people } =
    ids.length > 0
      ? await createSupabaseAdminClient().from("profiles").select("id, full_name").in("id", ids)
      : { data: [] };
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name || "Tanpa nama"]));
  const now = Date.now();
  const view = (row: TaskRow): ApprovalTaskView => ({
    id: row.id,
    docType: row.doc_type,
    docId: row.doc_id,
    label: row.label,
    status: row.status,
    dueAt: row.due_at,
    createdAt: row.created_at,
    actedAt: row.acted_at,
    note: row.note,
    requesterName: nameOf.get(row.requester_id) ?? "Karyawan",
    assigneeNames: row.assignee_ids.map((id) => nameOf.get(id) ?? "Tanpa nama"),
    mine: row.assignee_ids.includes(userId),
    overdue: row.status === "menunggu" && row.due_at !== null && Date.parse(row.due_at) < now,
  });
  const openViews = open.data.map(view);
  const latest = new Map<string, ApprovalTaskView>();
  for (const row of requested.data ?? []) {
    const key = `${row.doc_type}:${row.doc_id}`;
    if (!latest.has(key)) latest.set(key, view(row));
  }
  return {
    waiting: openViews.filter((task) => task.mine),
    others: isOwner ? openViews.filter((task) => !task.mine) : [],
    requested: [...latest.values()].slice(0, 20),
    history: (history.data ?? []).map(view),
  };
}

export interface FlowStep {
  kind: ApprovalStepKind;
  positionId: string | null;
  label: string;
  minAmount: number | null;
}

export interface ApprovalFlow {
  docType: ApprovalDocType;
  escalateHours: number;
  reminderHours: number;
  steps: FlowStep[];
}

export async function getApprovalFlows(): Promise<ApprovalFlow[]> {
  const supabase = await createSupabaseServerClient();
  const [settings, steps] = await Promise.all([
    supabase.from("approval_settings").select("doc_type, escalate_hours, reminder_hours"),
    supabase
      .from("approval_flow_steps")
      .select("doc_type, step_order, kind, position_id, label, min_amount")
      .order("step_order"),
  ]);
  if (steps.error) throw new Error(`Alur persetujuan gagal dimuat: ${steps.error.message}`);
  const settingOf = new Map((settings.data ?? []).map((row) => [row.doc_type, row]));
  const stepsOf = new Map<ApprovalDocType, FlowStep[]>();
  for (const row of steps.data) {
    const list = stepsOf.get(row.doc_type) ?? [];
    list.push({
      kind: row.kind,
      positionId: row.position_id,
      label: row.label,
      minAmount: row.min_amount,
    });
    stepsOf.set(row.doc_type, list);
  }
  return APPROVAL_DOC_TYPES.map((docType) => ({
    docType,
    escalateHours: settingOf.get(docType)?.escalate_hours ?? 24,
    reminderHours: settingOf.get(docType)?.reminder_hours ?? 12,
    steps: stepsOf.get(docType) ?? [],
  }));
}

export interface AwayPeriod {
  id: string;
  startsOn: string;
  endsOn: string;
  delegateName: string | null;
}

export interface AwayOverview {
  mine: AwayPeriod[];
  covering: (AwayPeriod & { personName: string })[];
}

export async function getAwayOverview(userId: string): Promise<AwayOverview> {
  const supabase = await createSupabaseServerClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const { data, error } = await supabase
    .from("approval_delegations")
    .select("id, user_id, delegate_id, starts_on, ends_on")
    .gte("ends_on", today)
    .order("starts_on");
  if (error) throw new Error(`Jadwal tidak di kantor gagal dimuat: ${error.message}`);
  const ids = [
    ...new Set(data.flatMap((row) => [row.user_id, row.delegate_id]).filter(Boolean)),
  ] as string[];
  const { data: people } =
    ids.length > 0
      ? await createSupabaseAdminClient().from("profiles").select("id, full_name").in("id", ids)
      : { data: [] };
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name || "Tanpa nama"]));
  const period = (row: (typeof data)[number]): AwayPeriod => ({
    id: row.id,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    delegateName: row.delegate_id ? (nameOf.get(row.delegate_id) ?? "Tanpa nama") : null,
  });
  return {
    mine: data.filter((row) => row.user_id === userId).map(period),
    covering: data
      .filter((row) => row.delegate_id === userId)
      .map((row) => ({ ...period(row), personName: nameOf.get(row.user_id) ?? "Tanpa nama" })),
  };
}
