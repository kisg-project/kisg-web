import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    SUPABASE_URL: z.url().optional(),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
    SUPABASE_SECRET_KEY: z.string().min(1).optional(),
    SENTRY_AUTH_TOKEN: z.string().min(1).optional(),
    SENTRY_ORG: z.string().min(1).optional(),
    SENTRY_PROJECT: z.string().min(1).optional(),
    ENABLE_DEV_UI: z.enum(["0", "1"]).optional(),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    PORTAL_HOST: z
      .string()
      .regex(/^company\.[a-z0-9.-]+(:\d+)?$/, "PORTAL_HOST harus berawalan company.")
      .optional(),
    CMS_HOST: z
      .string()
      .regex(/^cms\.[a-z0-9.-]+(:\d+)?$/, "CMS_HOST harus berawalan cms.")
      .optional(),
    AGENT_HOST: z
      .string()
      .regex(/^agen\.[a-z0-9.-]+(:\d+)?$/, "AGENT_HOST harus berawalan agen.")
      .optional(),
    BREVO_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.email().default("notifikasi@kisgroup.co.id"),
    EMAIL_FROM_NAME: z.string().min(1).default("KIS Group"),
    EMAIL_REPLY_TO: z.email().default("corporate@kisgroup.co.id"),
    MAILPIT_URL: z.url().optional(),
    VAPID_PUBLIC_KEY: z.string().min(1).optional(),
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z.string().min(1).default("mailto:notifikasi@kisgroup.co.id"),
    GEMINI_API_KEY: z.string().min(1).optional(),
    GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash"),
    CHAT_THINKING: z.enum(["minimal", "low", "medium"]).default("low"),
    CHAT_DAILY_TOKEN_LIMIT: z.coerce.number().int().positive().default(2_000_000),
    CHAT_MOCK: z.enum(["0", "1"]).optional(),
    GEOCODER_URL: z.url().default("https://nominatim.openstreetmap.org/reverse"),
    GEOCODER_MOCK: z.enum(["0", "1"]).optional(),
    FACE_MATCH_MOCK: z.enum(["0", "1"]).optional(),
    META_DATASET_ID: z
      .string()
      .regex(/^\d{5,20}$/)
      .optional(),
    META_ACCESS_TOKEN: z.string().min(1).optional(),
    META_GRAPH_VERSION: z
      .string()
      .regex(/^v\d+\.\d+$/)
      .default("v26.0"),
    META_GRAPH_URL: z.url().default("https://graph.facebook.com"),
    META_TEST_EVENT_CODE: z.string().min(1).optional(),
    META_APP_SECRET: z.string().min(16).optional(),
    META_WEBHOOK_VERIFY_TOKEN: z.string().min(16).optional(),
    META_PAGE_ACCESS_TOKEN: z.string().min(1).optional(),
    META_AD_ACCOUNT_ID: z
      .string()
      .regex(/^\d{5,25}$/)
      .optional(),
    META_ADS_ACCESS_TOKEN: z.string().min(1).optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.url(),
    NEXT_PUBLIC_SENTRY_DSN: z.url().optional(),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
    NEXT_PUBLIC_META_PIXEL_ID: z
      .string()
      .regex(/^\d{5,20}$/)
      .optional(),
  },
  runtimeEnv: {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
    SENTRY_ORG: process.env.SENTRY_ORG,
    SENTRY_PROJECT: process.env.SENTRY_PROJECT,
    ENABLE_DEV_UI: process.env.ENABLE_DEV_UI,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    PORTAL_HOST: process.env.PORTAL_HOST,
    CMS_HOST: process.env.CMS_HOST,
    AGENT_HOST: process.env.AGENT_HOST,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME,
    EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,
    MAILPIT_URL: process.env.MAILPIT_URL,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    CHAT_THINKING: process.env.CHAT_THINKING,
    CHAT_DAILY_TOKEN_LIMIT: process.env.CHAT_DAILY_TOKEN_LIMIT,
    CHAT_MOCK: process.env.CHAT_MOCK,
    GEOCODER_URL: process.env.GEOCODER_URL,
    GEOCODER_MOCK: process.env.GEOCODER_MOCK,
    FACE_MATCH_MOCK: process.env.FACE_MATCH_MOCK,
    META_DATASET_ID: process.env.META_DATASET_ID ?? process.env.NEXT_PUBLIC_META_PIXEL_ID,
    META_ACCESS_TOKEN: process.env.META_ACCESS_TOKEN,
    META_GRAPH_VERSION: process.env.META_GRAPH_VERSION,
    META_GRAPH_URL: process.env.META_GRAPH_URL,
    META_TEST_EVENT_CODE: process.env.META_TEST_EVENT_CODE,
    META_APP_SECRET: process.env.META_APP_SECRET,
    META_WEBHOOK_VERIFY_TOKEN: process.env.META_WEBHOOK_VERIFY_TOKEN,
    META_PAGE_ACCESS_TOKEN: process.env.META_PAGE_ACCESS_TOKEN,
    META_AD_ACCOUNT_ID: process.env.META_AD_ACCOUNT_ID?.replace(/^act_/, ""),
    META_ADS_ACCESS_TOKEN: process.env.META_ADS_ACCESS_TOKEN,
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.NEXT_PUBLIC_VERCEL_URL
        ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
        : undefined),
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID,
  },
  emptyStringAsUndefined: true,
});
