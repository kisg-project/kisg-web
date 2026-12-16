import "server-only";
import { CHAT_EVENTS, chatTopic, type ChatSessionStatus } from "@/config/chat";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface ChatReplyEvent {
  id: string;
  content: string;
  agentName: string;
  createdAt: string;
}

export interface ChatStatusEvent {
  status: ChatSessionStatus;
  agentName: string | null;
}

async function broadcast(sessionId: string, event: string, payload: object): Promise<void> {
  const admin = createSupabaseAdminClient();
  const channel = admin.channel(chatTopic(sessionId));
  try {
    const result = await channel.httpSend(event, payload);
    if (!result.success) console.error("Siaran chat gagal", result);
  } catch (error) {
    console.error("Siaran chat gagal", error);
  } finally {
    await admin.removeChannel(channel);
  }
}

export function broadcastChatReply(sessionId: string, reply: ChatReplyEvent): Promise<void> {
  return broadcast(sessionId, CHAT_EVENTS.reply, reply);
}

export function broadcastChatStatus(sessionId: string, status: ChatStatusEvent): Promise<void> {
  return broadcast(sessionId, CHAT_EVENTS.status, status);
}
