import type { Tracking } from "../schemas/lead";

export const TRACKING_KEY = "kis_touch";
const UTM_PARAMS = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_term: "utmTerm",
  fbclid: "fbclid",
} as const;

export function trackingFromUrl(url: URL, referrer: string): NonNullable<Tracking> {
  const tracking: NonNullable<Tracking> = { landingPath: url.pathname.slice(0, 300) };
  for (const [param, key] of Object.entries(UTM_PARAMS)) {
    const value = url.searchParams.get(param);
    if (value) tracking[key] = value.slice(0, key === "fbclid" ? 500 : 200);
  }
  if (referrer && !referrer.startsWith(url.origin)) tracking.referrer = referrer.slice(0, 500);
  const ref = url.searchParams.get("ref")?.trim().toUpperCase();
  if (ref && /^KIS[A-Z0-9]{5}$/.test(ref)) tracking.referralCode = ref;
  return tracking;
}

export function shouldReplace(next: NonNullable<Tracking>, stored: Tracking | null): boolean {
  if (!stored) return true;
  return Boolean(next.utmSource ?? next.fbclid ?? next.referrer ?? next.referralCode);
}

export function readTracking(): Tracking {
  try {
    const raw = window.localStorage.getItem(TRACKING_KEY);
    return raw ? (JSON.parse(raw) as Tracking) : undefined;
  } catch {
    return undefined;
  }
}

export function writeTracking(tracking: NonNullable<Tracking>): void {
  try {
    window.localStorage.setItem(TRACKING_KEY, JSON.stringify(tracking));
  } catch {
    return;
  }
}
