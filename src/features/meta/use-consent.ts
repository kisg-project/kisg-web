import { useSyncExternalStore } from "react";
import { CONSENT_CHANGE_EVENT, type ConsentValue } from "@/config/meta";
import { readConsent } from "./client";

function subscribe(callback: () => void): () => void {
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
  };
}

export function useConsent(): ConsentValue | null | "memuat" {
  return useSyncExternalStore<ConsentValue | null | "memuat">(
    subscribe,
    readConsent,
    () => "memuat",
  );
}
