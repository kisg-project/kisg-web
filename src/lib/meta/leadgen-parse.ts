import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { META_LEADGEN } from "@/config/meta";
import { normalizePhoneID } from "@/lib/format";

export function validSignature(raw: Buffer, header: string | null, secret: string): boolean {
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header?.trim() ?? "");
  if (!match?.[1]) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  const given = Buffer.from(match[1], "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const metaId = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,30}$/));

const changeSchema = z.object({
  field: z.string(),
  value: z
    .object({
      leadgen_id: metaId,
      form_id: metaId.optional(),
      page_id: metaId.optional(),
      ad_id: metaId.optional(),
      created_time: z.number().int().nonnegative().optional(),
    })
    .loose(),
});

const webhookSchema = z.object({
  object: z.literal("page"),
  entry: z.array(z.object({ changes: z.array(z.unknown()).default([]) }).loose()).max(200),
});

export interface LeadgenItem {
  leadgen_id: string;
  form_id?: string;
  page_id?: string;
  ad_id?: string;
  created_time?: number;
}

export function parseLeadgenWebhook(body: unknown): LeadgenItem[] | null {
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) return null;
  const items: LeadgenItem[] = [];
  for (const entry of parsed.data.entry) {
    for (const raw of entry.changes) {
      const change = changeSchema.safeParse(raw);
      if (!change.success || change.data.field !== "leadgen") continue;
      const { leadgen_id, form_id, page_id, ad_id, created_time } = change.data.value;
      items.push({ leadgen_id, form_id, page_id, ad_id, created_time });
    }
  }
  return items;
}

export const graphLeadSchema = z.object({
  id: z.string(),
  created_time: z.string().optional(),
  form_id: z.string().optional(),
  ad_id: z.string().optional(),
  adset_id: z.string().optional(),
  campaign_id: z.string().optional(),
  platform: z.string().optional(),
  is_organic: z.boolean().optional(),
  field_data: z
    .array(z.object({ name: z.string(), values: z.array(z.string()).default([]) }))
    .default([]),
});
export type GraphLead = z.infer<typeof graphLeadSchema>;

export interface MappedLead {
  fullName: string | null;
  phone: string | null;
  rawPhone: string | null;
  email: string | null;
  note: string | null;
}

const NAME_KEYS = ["full_name", "nama_lengkap", "nama"];
const PHONE_KEYS = ["phone_number", "nomor_hp", "no_hp", "nomor_whatsapp", "whatsapp"];
const EMAIL_KEYS = ["email", "work_email"];
const SKIP_KEYS = new Set([...NAME_KEYS, ...PHONE_KEYS, ...EMAIL_KEYS, "first_name", "last_name"]);

function fieldLabel(key: string): string {
  const text = key.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function mapLeadFields(fields: GraphLead["field_data"]): MappedLead {
  const values = new Map<string, string>();
  for (const field of fields) {
    const value = field.values
      .map((v) => v.trim())
      .filter(Boolean)
      .join(", ");
    if (value) values.set(field.name.toLowerCase(), value);
  }
  const pick = (keys: string[]) => keys.map((k) => values.get(k)).find(Boolean) ?? null;
  const split = [values.get("first_name"), values.get("last_name")].filter(Boolean).join(" ");
  const rawPhone = pick(PHONE_KEYS);
  const email = pick(EMAIL_KEYS)?.toLowerCase() ?? null;
  const note = [...values]
    .filter(([key]) => !SKIP_KEYS.has(key))
    .map(([key, value]) => `${fieldLabel(key)}: ${value}`)
    .join(". ");
  return {
    fullName: pick(NAME_KEYS) ?? (split || null),
    phone: rawPhone ? normalizePhoneID(rawPhone) : null,
    rawPhone,
    email: email && z.email().safeParse(email).success ? email : null,
    note: note ? note.slice(0, META_LEADGEN.noteMaxLength) : null,
  };
}

export function leadPlatformSource(platform: string | undefined): string {
  return platform?.toLowerCase() === "ig" ? "instagram" : "facebook";
}
