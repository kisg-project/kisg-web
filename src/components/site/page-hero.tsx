import type { ReactNode } from "react";
import Link from "next/link";
import { Container } from "@/components/shared/container";
import { JsonLd } from "@/components/shared/json-ld";
import { RoofLine } from "@/components/shared/roof-line";
import { env } from "@/env";
import { breadcrumbJsonLd, jsonLdGraph, type Crumb } from "@/lib/seo/structured-data";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export function PageHero({
  title,
  description,
  crumbs,
  children,
}: {
  title: string;
  description?: ReactNode;
  crumbs: readonly Crumb[];
  children?: ReactNode;
}) {
  const trail: Crumb[] = [{ name: "Beranda", path: "/" }, ...crumbs];
  return (
    <section className="relative isolate overflow-hidden bg-primary-950 text-white [--muted-foreground:var(--color-primary-200)] [--subtle-foreground:var(--color-primary-100)]">
      <JsonLd data={jsonLdGraph([breadcrumbJsonLd(env.NEXT_PUBLIC_SITE_URL, trail)])} />
      <RoofLine
        strokeWidth={1.5}
        className="roof-trace absolute -right-16 bottom-0 -z-10 hidden h-56 w-[36rem] text-highlight/40 md:block lg:right-8"
      />
      <Container className="py-14 sm:py-20 lg:py-24">
        <nav aria-label="Jejak halaman">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-primary-200">
            {trail.map((crumb, index) => {
              const last = index === trail.length - 1;
              return (
                <li key={crumb.path} className="flex min-w-0 items-center gap-1">
                  {last ? (
                    <span aria-current="page" className="truncate font-medium text-white">
                      {crumb.name}
                    </span>
                  ) : (
                    <>
                      <Link
                        href={crumb.path}
                        className="inline-flex min-h-6 items-center underline-offset-4 hover:text-white hover:underline"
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
        <h1 className="mt-6 max-w-4xl text-headline text-white lg:text-[3.75rem]">{title}</h1>
        {description ? (
          <p className="mt-5 max-w-2xl text-lead text-primary-100">{description}</p>
        ) : null}
        {children}
      </Container>
    </section>
  );
}
