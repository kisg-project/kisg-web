import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/shared/container";
import { JsonLd } from "@/components/shared/json-ld";
import { env } from "@/env";
import { breadcrumbJsonLd, jsonLdGraph, type Crumb } from "@/lib/seo/structured-data";
import { cn } from "@/lib/utils";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

function Trail({ trail, onPhoto }: { trail: readonly Crumb[]; onPhoto: boolean }) {
  return (
    <nav aria-label="Jejak halaman">
      <ol
        className={cn(
          "flex flex-wrap items-center gap-1 text-sm",
          onPhoto ? "text-primary-50" : "text-neutral-700",
        )}
      >
        {trail.map((crumb, index) => {
          const last = index === trail.length - 1;
          return (
            <li key={crumb.path} className="flex min-w-0 items-center gap-1">
              {last ? (
                <span
                  aria-current="page"
                  className={cn(
                    "truncate font-semibold",
                    onPhoto ? "text-white" : "text-primary-900",
                  )}
                >
                  {crumb.name}
                </span>
              ) : (
                <>
                  <Link
                    href={crumb.path}
                    className={cn(
                      "inline-flex min-h-6 items-center underline-offset-4 hover:underline",
                      onPhoto ? "hover:text-white" : "hover:text-primary-800",
                    )}
                  >
                    {crumb.name}
                  </Link>
                  <Icon icon={ArrowRight01Icon} aria-hidden="true" className="size-4" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function PageHero({
  title,
  description,
  crumbs,
  image = null,
  children,
}: {
  title: string;
  description?: ReactNode;
  crumbs: readonly Crumb[];
  image?: { src: string; alt: string } | null;
  children?: ReactNode;
}) {
  const trail: Crumb[] = [{ name: "Beranda", path: "/" }, ...crumbs];
  const jsonLd = <JsonLd data={jsonLdGraph([breadcrumbJsonLd(env.NEXT_PUBLIC_SITE_URL, trail)])} />;

  if (image) {
    return (
      <section className="relative isolate grid min-h-[26rem] overflow-hidden bg-primary-950 text-white sm:min-h-[30rem] lg:min-h-[34rem]">
        {jsonLd}
        <Image
          src={image.src}
          alt={image.alt}
          fill
          preload
          sizes="100vw"
          className="-z-10 object-cover object-[50%_60%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-primary-950/90 via-primary-950/45 to-primary-950/10"
        />
        <Container className="self-end pt-24 pb-12 sm:pb-16 lg:pb-20">
          <Trail trail={trail} onPhoto />
          <h1 className="mt-5 max-w-4xl text-display text-white">{title}</h1>
          {description ? (
            <p className="mt-4 max-w-2xl text-lead text-primary-50">{description}</p>
          ) : null}
          {children}
        </Container>
      </section>
    );
  }

  return (
    <section className="border-b border-primary-100 bg-primary-50 text-primary-950 [--muted-foreground:var(--color-neutral-700)] [--subtle-foreground:var(--color-neutral-700)]">
      {jsonLd}
      <Container className="py-12 sm:py-16 lg:py-20">
        <Trail trail={trail} onPhoto={false} />
        <h1 className="mt-5 max-w-4xl text-headline text-primary-950">{title}</h1>
        {description ? (
          <p className="mt-4 max-w-2xl text-lead text-neutral-700">{description}</p>
        ) : null}
        {children}
      </Container>
    </section>
  );
}
