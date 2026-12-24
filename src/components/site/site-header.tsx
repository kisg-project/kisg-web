import { Suspense } from "react";
import { Container } from "@/components/shared/container";
import { Logo } from "@/components/shared/logo";
import { siteNav, withProjectsHref } from "@/config/nav";
import { getProjectsHref } from "@/features/projects";
import { DesktopNav, NavLinks } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";

export async function SiteHeader() {
  const items = withProjectsHref(siteNav, await getProjectsHref());
  return (
    <header className="sticky top-0 z-40 h-(--header-height) border-b border-neutral-200 bg-background pt-safe">
      <Container className="relative flex h-full items-center justify-between gap-6">
        <Logo
          eager
          className="lg:absolute lg:top-1/2 lg:left-1/2 lg:z-10 lg:-translate-1/2"
          imageClassName="h-11 w-auto min-w-24"
        />
        <Suspense fallback={<NavLinks items={items} pathname="" />}>
          <DesktopNav items={items} />
        </Suspense>
        <MobileNav items={items} />
      </Container>
    </header>
  );
}
