"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { FormDialog } from "@/components/shared/form-dialog";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function DetailCard({
  itemLabel,
  title,
  meta,
  leading,
  status,
  dialogTitle,
  dialogDescription,
  dialogIcon = InformationCircleIcon,
  actions,
  className,
  defaultOpen = false,
  children,
}: {
  itemLabel?: string;
  title: string;
  meta?: ReactNode;
  leading?: ReactNode;
  status?: ReactNode;
  dialogTitle?: string;
  dialogDescription?: string;
  dialogIcon?: AppIcon;
  actions?: ReactNode;
  className?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <li aria-label={itemLabel} className={cn("min-w-0 list-none", className)}>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={dialogTitle ?? title}
        description={dialogDescription}
        icon={dialogIcon}
        trigger={
          <button
            type="button"
            className="group flex min-h-16 w-full items-center gap-3 rounded-xl border border-(--line-strong) bg-card px-3.5 py-3 text-left transition-colors hover:bg-(--band-soft) focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:active:scale-[0.99]"
          >
            <span className="sr-only">Lihat detail </span>
            {leading ? (
              <span aria-hidden="true" className="shrink-0">
                {leading}
              </span>
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-semibold">{title}</span>
              {meta ? (
                <span className="block truncate text-xs text-muted-foreground tabular-nums">
                  {meta}
                </span>
              ) : null}
            </span>
            {status ? <span className="shrink-0">{status}</span> : null}
            <Icon
              icon={ArrowRight01Icon}
              aria-hidden="true"
              className="arrow-nudge size-4 shrink-0 text-muted-foreground"
            />
          </button>
        }
      >
        <div className="grid gap-4 pb-1">{children}</div>
        <div className="sticky bottom-0 -mx-5 mt-5 flex flex-wrap justify-end gap-2.5 border-t border-border bg-popover px-5 py-3.5 *:h-10 *:flex-1 *:px-4 *:text-sm sm:-mx-6 sm:px-6 sm:py-4 sm:*:min-w-28 sm:*:flex-none">
          {actions}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setOpen(false);
            }}
          >
            Tutup
          </Button>
        </div>
      </FormDialog>
    </li>
  );
}

export function DetailRows({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-2.5 text-[0.8125rem]">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}
