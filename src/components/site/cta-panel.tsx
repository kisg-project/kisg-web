import type { ReactNode } from "react";
import Image from "next/image";
import { Container } from "@/components/shared/container";
import { Reveal } from "@/components/shared/reveal";
import { cn } from "@/lib/utils";

export function CtaPanel({
  id,
  title,
  description,
  action,
  image = null,
}: {
  id: string;
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  image?: { src: string; alt: string } | null;
}) {
  return (
    <section aria-labelledby={id} className="py-16 sm:py-20">
      <Container>
        <Reveal
          className={cn(
            "grid overflow-hidden rounded-3xl bg-primary text-primary-foreground",
            image && "lg:grid-cols-2",
          )}
        >
          <div
            className={cn(
              "flex flex-col items-start gap-7 px-5 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-16",
              !image && "md:flex-row md:items-center md:justify-between",
            )}
          >
            <div className="max-w-2xl">
              <h2 id={id} className="text-headline">
                {title}
              </h2>
              <p className="mt-4 text-lead text-primary-50">{description}</p>
            </div>
            {action ? (
              <div
                className={cn(
                  "w-full shrink-0 [&>*]:h-auto! [&>*]:min-h-12 [&>*]:w-full! [&>*]:py-3! [&>*]:text-center [&>*]:whitespace-normal!",
                  image ? "sm:w-auto sm:[&>*]:w-auto!" : "md:w-auto md:[&>*]:w-auto!",
                )}
              >
                {action}
              </div>
            ) : null}
          </div>
          {image ? (
            <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-80">
              <Image
                src={image.src}
                alt={image.alt}
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
              />
            </div>
          ) : null}
        </Reveal>
      </Container>
    </section>
  );
}
