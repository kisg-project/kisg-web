"use client";

import { useState } from "react";
import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ComputerIcon, Refresh01Icon, SmartPhone01Icon } from "@hugeicons/core-free-icons";

const SIZES = {
  hp: { label: "HP", width: 390, height: 780, icon: SmartPhone01Icon },
  desktop: { label: "Desktop", width: 1280, height: 800, icon: ComputerIcon },
} as const;

export function PreviewPanel({ src, version }: { src: string; version: string }) {
  const [size, setSize] = useState<keyof typeof SIZES>("hp");
  const [reload, setReload] = useState(0);
  const current = SIZES[size];
  const scale = size === "desktop" ? 0.5 : 1;

  return (
    <section aria-label="Pratinjau" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Pratinjau</h2>
        <div className="flex gap-1.5" role="group" aria-label="Ukuran pratinjau">
          {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={size === key ? "default" : "outline"}
              aria-pressed={size === key}
              onClick={() => {
                setSize(key);
              }}
            >
              <Icon icon={SIZES[key].icon} aria-hidden="true" />
              {SIZES[key].label}
            </Button>
          ))}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Muat ulang pratinjau"
            onClick={() => {
              setReload((value) => value + 1);
            }}
          >
            <Icon icon={Refresh01Icon} />
          </Button>
        </div>
      </div>
      <div
        role="region"
        aria-label={`Bingkai pratinjau ${current.label}`}
        tabIndex={0}
        className="min-w-0 overflow-auto rounded-xl border bg-muted/40 p-3 [contain:inline-size] outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <div
          className="mx-auto overflow-hidden rounded-lg border bg-background shadow-sm"
          style={{ width: current.width * scale, height: current.height * scale }}
        >
          <iframe
            key={`${size}-${version}-${String(reload)}`}
            title={`Pratinjau ${current.label}`}
            src={src}
            className={cn("origin-top-left border-0")}
            style={{
              width: current.width,
              height: current.height,
              transform: scale === 1 ? undefined : `scale(${String(scale)})`,
            }}
          />
        </div>
      </div>
    </section>
  );
}
