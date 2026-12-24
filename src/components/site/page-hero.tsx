import type { ReactNode } from "react";
import Link from "next/link";
import { Container } from "@/components/shared/container";
import { JsonLd } from "@/components/shared/json-ld";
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
    <section className="border-b border-primary-100 bg-primary-50 text-primary-950 [--muted-foreground:var(--color-neutral-700)] [--subtle-foreground:var(--color-neutral-700)]">
      <JsonLd data={jsonLdGraph([breadcrumbJsonLd(env.NEXT_PUBLIC_SITE_URL, trail)])} />
      <Container className="py-12 sm:py-16 lg:py-20">
        <nav aria-label="Jejak halaman">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-neutral-700">
            {trail.map((crumb, index) => {
              const last = index === trail.length - 1;
              return (
                <li key={crumb.path} className="flex min-w-0 items-center gap-1">
                  {last ? (
                    <span aria-current="page" className="truncate font-semibold text-primary-900">
                      {crumb.name}
                    </span>
                  ) : (
                    <>
                      <Link
                        href={crumb.path}
                        className="inline-flex min-h-6 items-center underline-offset-4 hover:text-primary-800 hover:underline"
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
        <h1 className="mt-5 max-w-4xl text-headline text-primary-950">{title}</h1>
        {description ? (
          <p className="mt-4 max-w-2xl text-lead text-neutral-700">{description}</p>
        ) : null}
        {children}
      </Container>
    </section>
  );
}
