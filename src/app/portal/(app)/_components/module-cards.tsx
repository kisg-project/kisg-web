"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/shared/icon";
import type { NavFeature, ShortcutTone } from "@/config/portal-nav";
import { cn } from "@/lib/utils";

const TONE: Record<ShortcutTone, string> = {
  green: "bg-primary-100 text-primary-800 ring-primary-200",
  violet: "bg-violet-100 text-violet-700 ring-violet-200",
  orange: "bg-orange-100 text-orange-700 ring-orange-200",
  blue: "bg-info-100 text-info-700 ring-info-200",
  red: "bg-danger-100 text-danger-700 ring-danger-200",
  amber: "bg-warning-100 text-warning-800 ring-warning-200",
  gold: "bg-gold-100 text-gold-800 ring-gold-200",
};

const NARROW = { cols: 4, perPage: 8 };
const WIDE = { cols: 6, perPage: 12 };

function place(index: number, layout: { cols: number; perPage: number }) {
  const page = Math.floor(index / layout.perPage);
  const slot = index % layout.perPage;
  return {
    column: page * layout.cols + (slot % layout.cols) + 1,
    row: Math.floor(slot / layout.cols) + 1,
  };
}

function pageCount(total: number, perPage: number) {
  return Math.max(1, Math.ceil(total / perPage));
}

export function ModuleCards({
  label,
  modules,
  className,
}: {
  label: string;
  modules: readonly NavFeature[];
  className?: string;
}) {
  const items = modules.filter((module) => module.ready);
  const listRef = useRef<HTMLUListElement>(null);
  const [view, setView] = useState({ page: 0, pages: pageCount(items.length, NARROW.perPage) });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () => {
      const width = list.clientWidth || 1;
      setView({
        page: Math.round(list.scrollLeft / width),
        pages: Math.max(1, Math.round(list.scrollWidth / width)),
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    list.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-(--line-strong) bg-(--band-soft) px-2 py-4",
        className,
      )}
    >
      <ul
        ref={listRef}
        aria-label={label}
        style={
          {
            "--n": pageCount(items.length, NARROW.perPage) * NARROW.cols,
            "--sn": pageCount(items.length, WIDE.perPage) * WIDE.cols,
          } as CSSProperties
        }
        className="grid w-full snap-x snap-mandatory [scrollbar-width:none] grid-cols-[repeat(var(--n),25%)] gap-y-4 overflow-x-auto overscroll-x-contain [contain:inline-size] sm:grid-cols-[repeat(var(--sn),calc(100%/6))] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((module, index) => {
          const narrow = place(index, NARROW);
          const wide = place(index, WIDE);
          return (
            <li
              key={module.href}
              style={
                {
                  "--c": narrow.column,
                  "--r": narrow.row,
                  "--sc": wide.column,
                  "--sr": wide.row,
                } as CSSProperties
              }
              className={cn(
                "[grid-column:var(--c)] [grid-row:var(--r)] flex justify-center px-1 sm:[grid-column:var(--sc)] sm:[grid-row:var(--sr)]",
                index % NARROW.cols === 0 ? "snap-start" : "snap-align-none",
                index % WIDE.cols === 0 ? "sm:snap-start" : "sm:snap-align-none",
              )}
            >
              <Link href={module.href} className="group flex w-full flex-col items-center gap-1.5">
                <span
                  className={cn(
                    "relative flex size-12 items-center justify-center rounded-full ring-1 transition-transform group-active:scale-95",
                    TONE[module.tone],
                  )}
                >
                  <Icon icon={module.icon} className="size-[1.375rem]" />
                </span>
                <span className="line-clamp-2 text-center text-[0.6875rem] leading-tight font-medium">
                  {module.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {view.pages > 1 ? (
        <div aria-hidden="true" className="mt-3 flex justify-center gap-1.5">
          {Array.from({ length: view.pages }, (_, page) => (
            <span
              key={page}
              className={cn(
                "h-1.5 rounded-full transition-[width,background-color] duration-200",
                page === view.page ? "w-4 bg-primary" : "w-1.5 bg-neutral-300",
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
