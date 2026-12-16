import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import { z } from "zod";
import { CHAT_LIMIT_REACHED, CHAT_LIMITS, CHAT_UNAVAILABLE } from "@/config/chat";
import { env } from "@/env";
import { getFeaturedProject, lowestPrice } from "@/features/projects";
import { chatRequestSchema, userText } from "@/features/chat/schemas/chat";
import { buildKnowledge } from "@/features/chat/server/knowledge";
import { chatModel } from "@/features/chat/server/model";
import { buildSystemPrompt } from "@/features/chat/server/prompt";
import { chatTools } from "@/features/chat/server/tools";
import { metaConsentGiven, metaServerEnabled, metaVisitor } from "@/lib/meta";
import { cleanChunk, cleanReply } from "@/features/chat/utils/sanitize";
import { notify } from "@/features/notifications/server";
import { formatDateWIB } from "@/lib/format";
import { clientIp, hashKey, hitRateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 30;

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

function fallback(text: string): Response {
  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute({ writer }) {
        writer.write({ type: "start", messageMetadata: { fallback: true } });
        writer.write({ type: "text-start", id: "fallback" });
        writer.write({ type: "text-delta", id: "fallback", delta: text });
        writer.write({ type: "text-end", id: "fallback" });
        writer.write({ type: "finish" });
      },
    }),
  });
}

function held(): Response {
  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      execute({ writer }) {
        writer.write({ type: "start", messageMetadata: { held: true } });
        writer.write({ type: "finish" });
      },
    }),
  });
}

function sanitizeTransform<TOOLS extends ToolSet>() {
  return () =>
    new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(chunk, controller) {
        controller.enqueue(
          chunk.type === "text-delta" ? { ...chunk, text: cleanChunk(chunk.text) } : chunk,
        );
      },
    });
}

async function chatMetaContext(pagePath: string | undefined) {
  if (!metaServerEnabled() || !(await metaConsentGiven())) return null;
  return {
    visitor: await metaVisitor(),
    pageUrl: pagePath ? new URL(pagePath.slice(0, 300), env.NEXT_PUBLIC_SITE_URL).toString() : null,
  };
}

export async function POST(request: Request) {
  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fallback(CHAT_UNAVAILABLE);
  const text = userText(parsed.data);
  if (!text) {
    return fallback(
      `Pesannya terlalu panjang. Coba ringkas, maksimal ${String(CHAT_LIMITS.maxMessageChars)} karakter.`,
    );
  }
  if (process.env.VERCEL_ENV === "preview") return fallback(CHAT_UNAVAILABLE);
  const model = chatModel();
  if (!model) return fallback(CHAT_UNAVAILABLE);

  const ip = await clientIp();
  if (!(await hitRateLimit("chat-ip", ip, 60 * 60, CHAT_LIMITS.messagesPerIpPerHour))) {
    return fallback(CHAT_LIMIT_REACHED);
  }

  const admin = createSupabaseAdminClient();
  const sessionId = parsed.data.id;
  const { data: session } = await admin
    .from("chat_sessions")
    .select("id, message_count, status, agent_id")
    .eq("id", sessionId)
    .maybeSingle();
  if (session?.status === "dipegang" && session.agent_id) {
    if (session.message_count >= CHAT_LIMITS.maxHeldMessagesPerSession) {
      return fallback(CHAT_LIMIT_REACHED);
    }
    const { error } = await admin
      .from("chat_messages")
      .insert({ session_id: sessionId, role: "user", content: text });
    if (error) return fallback(CHAT_UNAVAILABLE);
    await admin
      .from("chat_sessions")
      .update({
        message_count: session.message_count + 1,
        last_message_at: new Date().toISOString(),
      })
      .eq("id", sessionId);
    await notify([session.agent_id], {
      kind: "chat_pesan",
      title: "Pesan baru di chat website",
      body: text.slice(0, 140),
      href: `/portal/crm/inbox?chat=${sessionId}`,
      dedupeKey: `chat:${sessionId}:pesan:${String(Math.floor(Date.now() / 600_000))}`,
    });
    return held();
  }
  if (!session) {
    if (!(await verifyTurnstile(parsed.data.turnstileToken, ip))) {
      return fallback(
        "Maaf, verifikasi keamanan belum berhasil. Muat ulang halaman, atau lanjut lewat WhatsApp.",
      );
    }
    const { error } = await admin.from("chat_sessions").insert({
      id: sessionId,
      ip_hash: hashKey(ip),
      page_path: parsed.data.pagePath?.slice(0, 300) ?? null,
      user_agent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
    if (error) return fallback(CHAT_UNAVAILABLE);
  } else if (session.message_count >= CHAT_LIMITS.maxMessagesPerSession) {
    return fallback(CHAT_LIMIT_REACHED);
  }

  const { data: usage } = await admin
    .from("chat_usage_daily")
    .select("input_tokens, output_tokens")
    .eq("usage_date", todayWib())
    .maybeSingle();
  if (usage && usage.input_tokens + usage.output_tokens >= env.CHAT_DAILY_TOKEN_LIMIT) {
    return fallback(CHAT_UNAVAILABLE);
  }

  const { data: rows } = await admin
    .from("chat_messages")
    .select("role, content")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(CHAT_LIMITS.historyMessages);
  const history = (rows ?? []).reverse();
  await admin.from("chat_messages").insert({ session_id: sessionId, role: "user", content: text });
  await admin
    .from("chat_sessions")
    .update({
      message_count: (session?.message_count ?? 0) + 1,
      last_message_at: new Date().toISOString(),
    })
    .eq("id", sessionId);

  const [knowledge, featured] = await Promise.all([buildKnowledge(), getFeaturedProject()]);
  const result = streamText({
    model,
    instructions: buildSystemPrompt(knowledge, formatDateWIB(new Date())),
    messages: [
      ...history.map((row) => ({
        role: row.role === "user" ? ("user" as const) : ("assistant" as const),
        content: row.content,
      })),
      { role: "user" as const, content: text },
    ],
    tools: chatTools({
      sessionId,
      defaultPrice: featured ? lowestPrice(featured.unitTypes) : null,
      projectId: featured?.id ?? null,
      meta: await chatMetaContext(parsed.data.pagePath),
    }),
    stopWhen: stepCountIs(4),
    maxOutputTokens: CHAT_LIMITS.maxOutputTokens,
    providerOptions: { google: { thinkingConfig: { thinkingLevel: env.CHAT_THINKING } } },
    experimental_transform: sanitizeTransform(),
    onEnd: async ({ text: reply, usage: totalUsage }) => {
      const content = cleanReply(reply).slice(0, 4000);
      if (content) {
        await admin.from("chat_messages").insert({
          session_id: sessionId,
          role: "assistant",
          content,
          input_tokens: totalUsage.inputTokens ?? null,
          output_tokens: totalUsage.outputTokens ?? null,
        });
      }
      await admin.rpc("chat_record_usage", {
        p_input_tokens: totalUsage.inputTokens ?? 0,
        p_output_tokens: totalUsage.outputTokens ?? 0,
      });
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: () => CHAT_UNAVAILABLE,
    }),
  });
}

const syncSchema = z.object({
  session: z.uuid(),
  after: z.iso.datetime({ offset: true }).optional(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = syncSchema.safeParse({
    session: url.searchParams.get("session"),
    after: url.searchParams.get("after") ?? undefined,
  });
  if (!parsed.success || process.env.VERCEL_ENV === "preview") {
    return Response.json({ status: null, agentName: null, messages: [] }, { status: 400 });
  }
  if (!(await hitRateLimit("chat-sync", await clientIp(), 60 * 60, 300))) {
    return Response.json({ status: null, agentName: null, messages: [] }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data: session } = await admin
    .from("chat_sessions")
    .select("status, agent:profiles!chat_sessions_agent_id_fkey(full_name)")
    .eq("id", parsed.data.session)
    .maybeSingle();
  if (!session) return Response.json({ status: null, agentName: null, messages: [] });
  let query = admin
    .from("chat_messages")
    .select("id, content, created_at, sender:profiles!chat_messages_sender_id_fkey(full_name)")
    .eq("session_id", parsed.data.session)
    .eq("role", "agent")
    .order("created_at", { ascending: true })
    .limit(50);
  if (parsed.data.after) query = query.gt("created_at", parsed.data.after);
  const { data: rows } = await query;
  return Response.json(
    {
      status: session.status,
      agentName: session.status === "dipegang" ? (session.agent?.full_name ?? null) : null,
      messages: (rows ?? []).map((row) => ({
        id: row.id,
        content: row.content,
        agentName: row.sender?.full_name ?? "Marketing KIS",
        createdAt: row.created_at,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
