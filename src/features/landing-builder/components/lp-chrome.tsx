import Link from "next/link";
import { Container } from "@/components/shared/container";
import { Icon } from "@/components/shared/icon";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { formatOfficeAddress, siteConfig, whatsappLink } from "@/config/site";
import { CookieSettingsButton } from "@/features/meta";
import { Call02Icon, SentIcon } from "@hugeicons/core-free-icons";
import { LEAD_ANCHOR } from "./landing-blocks";

export function LpHeader({ message }: { message: string }) {
  return (
    <header className="sticky top-0 z-40 h-(--header-height) border-b border-neutral-200 bg-background/95 pt-safe backdrop-blur-md supports-[backdrop-filter]:bg-background/85">
      <Container className="flex h-full items-center justify-between gap-4">
        <Logo eager imageClassName="h-10 w-auto min-w-24 sm:h-11" />
        <Button asChild size="sm" className="sm:h-11 sm:px-5">
          <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">
            <Icon icon={Call02Icon} aria-hidden="true" />
            Chat WhatsApp
          </a>
        </Button>
      </Container>
    </header>
  );
}

export function LpFooter() {
  return (
    <footer className="border-t-2 border-highlight bg-footer pt-10 pb-28 text-sm text-primary-100 lg:pb-10">
      <Container className="grid gap-6 md:grid-cols-2 md:items-end">
        <div>
          <Logo tone="light" imageClassName="h-10 w-auto min-w-24" />
          <p className="mt-4 font-semibold text-white">{siteConfig.legalName}</p>
          <p className="mt-1 max-w-md">{formatOfficeAddress()}</p>
        </div>
        <nav
          aria-label="Tautan kebijakan"
          className="flex flex-wrap gap-x-6 gap-y-2 md:justify-end"
        >
          <Link href="/kebijakan-privasi" className="underline-offset-4 hover:underline">
            Kebijakan privasi
          </Link>
          <Link href="/syarat-ketentuan" className="underline-offset-4 hover:underline">
            Syarat dan ketentuan
          </Link>
          <CookieSettingsButton className="text-left underline-offset-4 hover:underline" />
        </nav>
      </Container>
    </footer>
  );
}

export function LpActionBar({ message, withLeadLink }: { message: string; withLeadLink: boolean }) {
  return (
    <nav
      aria-label="Aksi cepat"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
    >
      <div
        className={
          withLeadLink ? "mx-auto grid max-w-lg grid-cols-2 gap-3" : "mx-auto grid max-w-lg"
        }
      >
        <Button asChild variant="outline" size="lg">
          <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">
            <Icon icon={Call02Icon} aria-hidden="true" />
            WhatsApp
          </a>
        </Button>
        {withLeadLink ? (
          <Button asChild variant="highlight" size="lg">
            <a href={`#${LEAD_ANCHOR}`}>
              <Icon icon={SentIcon} aria-hidden="true" />
              Minta penawaran
            </a>
          </Button>
        ) : null}
      </div>
    </nav>
  );
}
