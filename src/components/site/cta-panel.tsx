import type { ReactNode } from "react";
import { Container } from "@/components/shared/container";
import { Reveal } from "@/components/shared/reveal";

export function CtaPanel({
  id,
  title,
  description,
  action,
}: {
  id: string;
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="py-16 sm:py-20">
      <Container>
        <Reveal className="flex flex-col items-start gap-7 rounded-3xl bg-primary px-5 py-9 text-primary-foreground sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between lg:px-14">
          <div className="max-w-2xl">
            <h2 id={id} className="text-headline">
              {title}
            </h2>
            <p className="mt-3 text-lead text-primary-50">{description}</p>
          </div>
          {action ? (
            <div className="w-full shrink-0 md:w-auto [&>*]:h-auto! [&>*]:min-h-12 [&>*]:w-full! [&>*]:py-3! [&>*]:text-center [&>*]:whitespace-normal! md:[&>*]:w-auto!">
              {action}
            </div>
          ) : null}
        </Reveal>
      </Container>
    </section>
  );
}
