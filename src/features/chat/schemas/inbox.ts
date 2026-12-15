import { z } from "zod";
import { CHAT_LIMITS } from "@/config/chat";

export const chatSessionIdSchema = z.object({ sessionId: z.uuid() });

export const chatReplySchema = z.object({
  sessionId: z.uuid(),
  clientId: z.uuid(),
  content: z
    .string()
    .trim()
    .min(1, "Tulis balasan dulu.")
    .max(
      CHAT_LIMITS.maxReplyChars,
      `Balasan maksimal ${String(CHAT_LIMITS.maxReplyChars)} karakter.`,
    ),
});

export const chatTransferSchema = z.object({
  sessionId: z.uuid(),
  agentId: z.uuid("Pilih marketing tujuan."),
});

export type ChatReplyInput = z.input<typeof chatReplySchema>;
export type ChatTransferInput = z.input<typeof chatTransferSchema>;
