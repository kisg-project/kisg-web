import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

interface SectionProps extends Omit<ComponentProps<"section">, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  tone?: "default" | "surface";
  action?: ReactNode;
}

export function Section({
  title,
  description,
  tone = "default",
  action,
  className,
  children,
  ...props
}: SectionProps) {
  const headingId = props.id ? `${props.id}-judul` : undefined;
  return (
    <section
      aria-labelledby={title && headingId ? headingId : undefined}
      className={cn(
        "py-16 sm:py-20 lg:py-24",
        tone === "surface" &&
          "bg-surface text-surface-foreground [--muted-foreground:var(--color-neutral-700)]",
        className,
      )}
      {...props}
    >
      <Container>
        {title ? (
          <header className="mb-10 flex flex-col gap-5 sm:mb-12 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <h2 id={headingId} className="text-headline text-primary-950">
                {title}
              </h2>
              {description ? (
                <p
                  className={cn(
                    "mt-3 max-w-2xl text-lead",
                    tone === "surface" ? "text-subtle-foreground" : "text-muted-foreground",
                  )}
                >
                  {description}
                </p>
              ) : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </header>
        ) : null}
        {children}
      </Container>
    </section>
  );
}
