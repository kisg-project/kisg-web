"use client";

import { useEffect } from "react";

export const LANDING_VISIT_ENDPOINT = "/api/lp/kunjungan";

export function LandingVisit({ pageId }: { pageId: string }) {
  useEffect(() => {
    const body = JSON.stringify({ pageId });
    if (navigator.sendBeacon(LANDING_VISIT_ENDPOINT, body)) return;
    void fetch(LANDING_VISIT_ENDPOINT, { method: "POST", body, keepalive: true }).catch(
      () => undefined,
    );
  }, [pageId]);
  return null;
}
