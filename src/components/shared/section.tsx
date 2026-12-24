import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

interface SectionProps extends Omit<ComponentProps<"section">, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  tone?: "default" | "surface" | "dark";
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
        "py-16 sm:py-24 lg:py-28",
        tone === "surface" &&
          "bg-surface text-surface-foreground [--muted-foreground:var(--color-neutral-700)]",
        tone === "dark" && "bg-primary-950 text-white",
        className,
      )}
      {...props}
    >
      <Container>
        {title ? (
          <header className="mb-10 flex flex-col gap-5 sm:mb-14 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <h2
                id={headingId}
                className={cn("text-headline", tone === "dark" ? "text-white" : "text-primary-950")}
              >
                {title}
              </h2>
              {description ? (
                <p
                  className={cn(
                    "mt-4 max-w-2xl text-lead",
                    tone === "dark"
                      ? "text-primary-100"
                      : tone === "surface"
                        ? "text-subtle-foreground"
                        : "text-muted-foreground",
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
