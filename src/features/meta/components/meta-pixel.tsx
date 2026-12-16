"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadPixel, pixelTrack, sendBrowserEvent } from "../client";
import { useConsent } from "../use-consent";

const PROJECT_PATH = /^\/proyek\/([a-z0-9-]{1,120})$/;
const WHATSAPP_HOST = /^(wa\.me|api\.whatsapp\.com)$/;

function track(name: "PageView" | "ViewContent" | "Contact", contentIds?: string[]) {
  const eventId = crypto.randomUUID();
  const params = contentIds ? { content_ids: contentIds, content_type: "product" } : {};
  pixelTrack(name, eventId, params);
  const fbclid = new URLSearchParams(window.location.search).get("fbclid") ?? undefined;
  sendBrowserEvent({ name, eventId, contentIds, fbclid: fbclid?.slice(0, 500) });
}

export function MetaPixel({ pixelId }: { pixelId: string | null }) {
  const pathname = usePathname();
  const consent = useConsent();
  const active = consent === "terima" && Boolean(pixelId);

  useEffect(() => {
    if (active && pixelId) loadPixel(pixelId);
  }, [active, pixelId]);

  useEffect(() => {
    if (!active) return;
    track("PageView");
    const project = PROJECT_PATH.exec(pathname)?.[1];
    if (project) track("ViewContent", [project]);
  }, [active, pathname]);

  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      try {
        if (WHATSAPP_HOST.test(new URL(link.href).hostname)) track("Contact");
      } catch {
        return;
      }
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [active]);

  return null;
}
