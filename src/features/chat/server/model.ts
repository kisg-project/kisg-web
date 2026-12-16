import "server-only";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { simulateReadableStream, type LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { env } from "@/env";

export const MOCK_FAILURE_TRIGGER = "uji gangguan";
export const MOCK_HANDOFF_TRIGGER = "uji serahkan";

const MOCK_USAGE = {
  inputTokens: { total: 40, noCache: 40, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};

function lastUserText(prompt: unknown): string {
  if (!Array.isArray(prompt)) return "";
  for (let index = prompt.length - 1; index >= 0; index -= 1) {
    const message = prompt[index] as { role?: string; content?: unknown };
    if (message.role !== "user" || !Array.isArray(message.content)) continue;
    return (message.content as { type?: string; text?: string }[])
      .filter((part) => part.type === "text")
      .map((part) => part.text ?? "")
      .join(" ");
  }
  return "";
}

function afterTool(prompt: unknown): boolean {
  if (!Array.isArray(prompt)) return false;
  const last = prompt.at(-1) as { role?: string } | undefined;
  return last?.role === "tool";
}

function mockModel(): LanguageModel {
  return new MockLanguageModelV4({
    doStream: ({ prompt }) => {
      const question = lastUserText(prompt);
      if (question.toLowerCase().includes(MOCK_FAILURE_TRIGGER)) {
        return Promise.reject(new Error("Model tiruan sengaja gagal."));
      }
      if (question.toLowerCase().includes(MOCK_HANDOFF_TRIGGER) && !afterTool(prompt)) {
        return Promise.resolve({
          stream: simulateReadableStream({
            chunks: [
              {
                type: "tool-call" as const,
                toolCallId: "serah-1",
                toolName: "handoff_to_human",
                input: JSON.stringify({ reason: "survei", summary: "Ingin jadwal survei unit." }),
              },
              {
                type: "finish" as const,
                finishReason: { unified: "tool-calls" as const, raw: undefined },
                logprobs: undefined,
                usage: MOCK_USAGE,
              },
            ],
            chunkDelayInMs: 5,
          }),
        });
      }
      const words =
        `Halo, saya Jaka dari KIS Group. Pertanyaan Anda: ${question}. Ada yang bisa saya bantu lagi?`
          .split(" ")
          .map((word, index, all) => (index < all.length - 1 ? `${word} ` : word));
      return Promise.resolve({
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start" as const, id: "t1" },
            ...words.map((delta) => ({ type: "text-delta" as const, id: "t1", delta })),
            { type: "text-end" as const, id: "t1" },
            {
              type: "finish" as const,
              finishReason: { unified: "stop" as const, raw: undefined },
              logprobs: undefined,
              usage: MOCK_USAGE,
            },
          ],
          chunkDelayInMs: 5,
        }),
      });
    },
  });
}

export function chatModel(): LanguageModel | null {
  if (env.CHAT_MOCK === "1") return mockModel();
  if (!env.GEMINI_API_KEY) return null;
  return createGoogleGenerativeAI({ apiKey: env.GEMINI_API_KEY })(env.GEMINI_MODEL);
}
