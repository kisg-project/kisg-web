import "server-only";
import { CHAT_LIMITS, CHAT_SESSION_STATUSES, type ChatSessionStatus } from "@/config/chat";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ChatInboxFilter = "perlu" | "semua";

export interface ChatInboxMessage {
  id: string;
  role: "user" | "assistant" | "agent";
  content: string;
  createdAt: string;
  senderName: string | null;
}

export interface ChatInboxSession {
  id: string;
  status: ChatSessionStatus;
  createdAt: string;
  lastMessageAt: string;
  pagePath: string | null;
  handoffSummary: string | null;
  leadId: string | null;
  leadName: string | null;
  agentId: string | null;
  agentName: string | null;
  messages: ChatInboxMessage[];
}

function isStatus(value: string): value is ChatSessionStatus {
  return (CHAT_SESSION_STATUSES as readonly string[]).includes(value);
}

function isRole(value: string): value is ChatInboxMessage["role"] {
  return value === "user" || value === "assistant" || value === "agent";
}

export async function listChatInbox(
  filter: ChatInboxFilter,
  userId: string,
  manager: boolean,
): Promise<ChatInboxSession[]> {
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - CHAT_LIMITS.inboxDays * 86_400_000).toISOString();
  let query = supabase
    .from("chat_sessions")
    .select(
      "id, status, created_at, last_message_at, page_path, handoff_summary, lead_id, agent_id, lead:leads(full_name)",
    )
    .gte("last_message_at", since)
    .order("last_message_at", { ascending: false })
    .limit(50);
  if (filter === "perlu") {
    query = manager
      ? query.in("status", ["diserahkan", "dipegang"])
      : query.or(`status.eq.diserahkan,agent_id.eq.${userId}`);
  }
  const { data: sessions, error } = await query;
  if (error) throw new Error(`Inbox chat gagal dimuat: ${error.message}`);
  const rows = sessions.filter((row) => isStatus(row.status));
  if (rows.length === 0) return [];
  const { data: messages, error: messageError } = await supabase
    .from("chat_messages")
    .select("id, session_id, role, content, created_at, sender_id")
    .in(
      "session_id",
      rows.map((row) => row.id),
    )
    .order("created_at", { ascending: true })
    .limit(3000);
  if (messageError) throw new Error(`Pesan chat gagal dimuat: ${messageError.message}`);
  const peopleIds = [
    ...new Set(
      [...rows.map((row) => row.agent_id), ...messages.map((message) => message.sender_id)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  const names = new Map<string, string>();
  if (peopleIds.length > 0) {
    const { data: people } = await createSupabaseAdminClient()
      .from("profiles")
      .select("id, full_name")
      .in("id", peopleIds);
    for (const person of people ?? []) names.set(person.id, person.full_name || "Marketing");
  }
  const bySession = new Map<string, ChatInboxMessage[]>();
  for (const message of messages) {
    if (!isRole(message.role)) continue;
    const list = bySession.get(message.session_id) ?? [];
    list.push({
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.created_at,
      senderName: message.sender_id ? (names.get(message.sender_id) ?? null) : null,
    });
    bySession.set(message.session_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    status: row.status as ChatSessionStatus,
    createdAt: row.created_at,
    lastMessageAt: row.last_message_at,
    pagePath: row.page_path,
    handoffSummary: row.handoff_summary,
    leadId: row.lead_id,
    leadName: row.lead?.full_name ?? null,
    agentId: row.agent_id,
    agentName: row.agent_id ? (names.get(row.agent_id) ?? null) : null,
    messages: bySession.get(row.id) ?? [],
  }));
}

export async function canTakeChat(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("chat_can_take");
  if (error) throw new Error(`Status tugas chat gagal dibaca: ${error.message}`);
  return data;
}
