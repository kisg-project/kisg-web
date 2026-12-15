"use server";

import { after } from "next/server";
import { CHAT_INBOX_ROLES, CHAT_MANAGER_ROLES } from "@/config/chat";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { broadcastChatReply, broadcastChatStatus } from "../server/realtime";
import { chatReplySchema, chatSessionIdSchema, chatTransferSchema } from "../schemas/inbox";

const inboxClient = roleActionClient(CHAT_INBOX_ROLES);
const managerClient = roleActionClient(CHAT_MANAGER_ROLES);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

async function displayName(userId: string): Promise<string> {
  const { data } = await createSupabaseAdminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return data?.full_name.trim().split(/\s+/).slice(0, 2).join(" ") || "Marketing KIS";
}

export const takeChatAction = inboxClient
  .inputSchema(chatSessionIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("take_chat", { p_session: parsedInput.sessionId });
    if (error) throw rpcError(error, "Chat gagal diambil alih");
    const agentName = await displayName(ctx.userId);
    after(() => broadcastChatStatus(parsedInput.sessionId, { status: "dipegang", agentName }));
    return { ok: true as const };
  });

export const replyChatAction = inboxClient
  .inputSchema(chatReplySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("send_chat_reply", {
      p_session: parsedInput.sessionId,
      p_content: parsedInput.content,
      p_client_id: parsedInput.clientId,
    });
    if (error) throw rpcError(error, "Balasan gagal dikirim");
    const row = data[0];
    if (!row) throw new Error("Balasan gagal dikirim: baris tidak kembali");
    const agentName = await displayName(ctx.userId);
    after(() =>
      broadcastChatReply(parsedInput.sessionId, {
        id: row.message_id,
        content: parsedInput.content,
        agentName,
        createdAt: row.sent_at,
      }),
    );
    return { ok: true as const };
  });

export const releaseChatAction = inboxClient
  .inputSchema(chatSessionIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("release_chat", { p_session: parsedInput.sessionId });
    if (error) throw rpcError(error, "Chat gagal dikembalikan");
    after(() => broadcastChatStatus(parsedInput.sessionId, { status: "aktif", agentName: null }));
    return { ok: true as const };
  });

export const transferChatAction = managerClient
  .inputSchema(chatTransferSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("transfer_chat", {
      p_session: parsedInput.sessionId,
      p_agent: parsedInput.agentId,
    });
    if (error) throw rpcError(error, "Chat gagal dipindahkan");
    const agentName = await displayName(parsedInput.agentId);
    after(() => broadcastChatStatus(parsedInput.sessionId, { status: "dipegang", agentName }));
    if (parsedInput.agentId !== ctx.userId) {
      await notify([parsedInput.agentId], {
        kind: "chat_menunggu",
        title: "Chat website dipindahkan ke Anda",
        body: "Pengunjung menunggu balasan di inbox chat.",
        href: `/portal/crm/inbox?chat=${parsedInput.sessionId}`,
        dedupeKey: `chat:${parsedInput.sessionId}:pindah:${parsedInput.agentId}:${String(Date.now())}`,
      });
    }
    return { ok: true as const };
  });
