"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CONSENT_OPEN_EVENT, type ConsentValue } from "@/config/meta";
import { writeConsent } from "../client";
import { useConsent } from "../use-consent";

export function ConsentBanner() {
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOpen = () => {
      setReopened(true);
      requestAnimationFrame(() => first.current?.focus());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
    };
  }, []);

  if (consent === "memuat" || (consent !== null && !reopened)) return null;

  const choose = (value: ConsentValue) => {
    setReopened(false);
    writeConsent(value);
  };

  return (
    <section
      aria-label="Persetujuan cookie"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg motion-safe:animate-[float-in_300ms_ease-out]"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm leading-relaxed text-foreground">
          Kami memakai cookie untuk mengukur kunjungan dan iklan.{" "}
          <Link
            href="/kebijakan-privasi"
            className="font-semibold text-primary underline underline-offset-2"
          >
            Kebijakan privasi
          </Link>
        </p>
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:w-64">
          <Button
            ref={first}
            type="button"
            variant="outline"
            onClick={() => {
              choose("tolak");
            }}
          >
            Tolak
          </Button>
          <Button
            type="button"
            onClick={() => {
              choose("terima");
            }}
          >
            Terima
          </Button>
        </div>
      </div>
    </section>
  );
}
