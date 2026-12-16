import {
  CONSENT_CHANGE_EVENT,
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_VALUES,
  META_PIXEL_SCRIPT,
  type BrowserMetaEvent,
  type ConsentValue,
} from "@/config/meta";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export function readConsent(): ConsentValue | null {
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  const value = match?.slice(CONSENT_COOKIE.length + 1);
  return CONSENT_VALUES.find((option) => option === value) ?? null;
}

export function writeConsent(value: ConsentValue): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${String(CONSENT_MAX_AGE_SECONDS)}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent<ConsentValue>(CONSENT_CHANGE_EVENT, { detail: value }));
}

export function loadPixel(pixelId: string): void {
  if (window.fbq) return;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  window.fbq = fbq;
  window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = META_PIXEL_SCRIPT;
  document.head.append(script);
  fbq("init", pixelId);
}

export function pixelTrack(name: string, eventId: string, params: Record<string, unknown> = {}) {
  if (readConsent() !== "terima") return;
  window.fbq?.("track", name, params, { eventID: eventId });
}

export function sendBrowserEvent(input: {
  name: BrowserMetaEvent;
  eventId: string;
  contentIds?: string[];
  fbclid?: string;
}): void {
  void fetch("/api/meta/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, url: window.location.href.slice(0, 1000) }),
    keepalive: true,
  }).catch(() => undefined);
}
