import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "-mx-4 -mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-b border-(--line-strong) bg-(--band,var(--color-neutral-100)) px-4 py-3.5 lg:-mx-6 lg:px-6 dark:bg-neutral-900",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="truncate text-base leading-tight font-semibold tracking-tight sm:text-lg">
          {title}
        </h1>
        {description ? (
          <p className="mt-0.5 line-clamp-2 text-xs text-neutral-700 dark:text-neutral-300">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
