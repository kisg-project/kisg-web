"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeStat } from "../utils/stats";

const DURATION_MS = 1400;

function format(value: number): string {
  return new Intl.NumberFormat("id-ID", { useGrouping: value >= 10_000 }).format(value);
}

function CountUp({ stat }: { stat: HomeStat }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(stat.value);

  useEffect(() => {
    const element = ref.current;
    if (!element || !stat.countUp) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight * 0.9) return;

    let frame = 0;
    setShown(0);
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / DURATION_MS);
        const eased = 1 - (1 - progress) ** 3;
        setShown(Math.round(stat.value * eased));
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [stat.countUp, stat.value]);

  return (
    <span ref={ref} className="tabular">
      {format(shown)}
      {stat.suffix}
    </span>
  );
}

export function StatsStrip({ stats }: { stats: readonly HomeStat[] }) {
  if (stats.length === 0) return null;
  return (
    <section
      aria-label="KIS Group dalam angka"
      className="border-b border-neutral-200 bg-background"
    >
      <dl className="mx-auto grid w-full max-w-7xl px-4 sm:grid-cols-3 sm:px-6 lg:px-8">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex items-baseline gap-4 border-b border-neutral-200 py-6 last:border-b-0 sm:flex-col sm:gap-2 sm:border-b-0 sm:border-l sm:py-10 sm:pl-8 sm:first:border-l-0 sm:first:pl-0 lg:py-12"
          >
            <dt className="order-2 text-sm text-subtle-foreground sm:text-base">{stat.label}</dt>
            <dd className="order-1 min-w-20 text-4xl font-bold tracking-[-0.03em] text-primary-950 sm:text-5xl lg:text-6xl">
              <CountUp stat={stat} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
