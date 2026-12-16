export const CONSENT_COOKIE = "kis_consent";
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 182;
export const CONSENT_VALUES = ["terima", "tolak"] as const;
export type ConsentValue = (typeof CONSENT_VALUES)[number];
export const CONSENT_OPEN_EVENT = "kis:atur-cookie";
export const CONSENT_CHANGE_EVENT = "kis:cookie";

export const BROWSER_META_EVENTS = ["PageView", "ViewContent", "Contact"] as const;
export type BrowserMetaEvent = (typeof BROWSER_META_EVENTS)[number];

export const META_OUTBOX = {
  batchSize: 100,
  maxBatchesPerRun: 5,
  eventRateLimitPerHour: 300,
} as const;

export const META_WORKER_PATH = "/api/cron/meta-outbox";

export const META_LEADGEN = {
  batchSize: 20,
  webhookRateLimitPerMinute: 600,
  noteMaxLength: 1000,
  fields: "created_time,field_data,form_id,ad_id,adset_id,campaign_id,platform,is_organic",
} as const;
export const META_PIXEL_SCRIPT = "https://connect.facebook.net/en_US/fbevents.js";
