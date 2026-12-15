export const CHAT_ASSISTANT = {
  name: "Jaka",
  role: "Asisten virtual KIS Group",
} as const;

export const CHAT_LIMITS = {
  maxMessageChars: 500,
  maxMessagesPerSession: 40,
  maxHeldMessagesPerSession: 200,
  messagesPerIpPerHour: 60,
  historyMessages: 16,
  maxOutputTokens: 1200,
  maxReplyChars: 2000,
  inboxDays: 14,
} as const;

export const CHAT_GREETING =
  "Halo, saya Jaka, asisten virtual KIS Group. Saya bisa bantu soal rumah di Sejahtera Green Village, harga, simulasi cicilan KPR, dan jadwal survei.";

export const CHAT_SUGGESTIONS = [
  "Berapa harga rumahnya?",
  "Hitung cicilan KPR",
  "Lokasinya di mana?",
  "Saya mau survei lokasi",
] as const;

export const CHAT_UNAVAILABLE =
  "Maaf, Jaka sedang tidak bisa membalas saat ini. Silakan lanjut lewat WhatsApp, marketing kami siap membantu.";

export const CHAT_LIMIT_REACHED =
  "Percakapan ini sudah cukup panjang. Supaya lebih cepat, lanjutkan dengan marketing kami lewat WhatsApp.";

export const CHAT_EVENTS = {
  reply: "balasan",
  status: "status",
} as const;

export function chatTopic(sessionId: string): string {
  return `chat:${sessionId}`;
}

export const CHAT_SESSION_STATUSES = ["aktif", "diserahkan", "dipegang", "selesai"] as const;
export type ChatSessionStatus = (typeof CHAT_SESSION_STATUSES)[number];

export const CHAT_STATUS_META: Record<ChatSessionStatus, { label: string; tone: string }> = {
  aktif: { label: "Dijawab Jaka", tone: "bg-sky-100 text-sky-800" },
  diserahkan: { label: "Menunggu marketing", tone: "bg-amber-100 text-amber-800" },
  dipegang: { label: "Dipegang marketing", tone: "bg-emerald-100 text-emerald-800" },
  selesai: { label: "Selesai", tone: "bg-neutral-100 text-neutral-700" },
};

export const CHAT_INBOX_ROLES = ["owner", "admin", "marketing_manager", "marketing"] as const;
export const CHAT_MANAGER_ROLES = ["owner", "admin", "marketing_manager"] as const;
