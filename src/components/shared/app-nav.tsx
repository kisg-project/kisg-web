"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  ArrowLeftDoubleIcon,
  ArrowRightDoubleIcon,
  Loading03Icon,
  Logout03Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  Settings02Icon,
  Sun03Icon,
  UserCircleIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { useSwipeClose } from "@/components/shared/use-swipe-close";
import { cn } from "@/lib/utils";
import type { PortalNavItem } from "@/config/portal-nav";

export interface ShellConfig {
  base: string;
  brand: string;
  navLabel: string;
  bottomLabel: string;
  account: { href: string; label: string; railLabel: string } | null;
  logoutAction: string;
}

function normalize(pathname: string, base: string): string {
  return pathname.startsWith(base) ? pathname : `${base}${pathname === "/" ? "" : pathname}`;
}

function isActive(pathname: string, item: Pick<PortalNavItem, "href" | "home">, base: string) {
  const path = normalize(pathname, base);
  if (item.home) return path === base || path === item.href;
  return path === item.href || path.startsWith(`${item.href}/`);
}

const CIRCLE =
  "flex size-10 items-center justify-center rounded-full border transition-colors motion-safe:active:scale-95";
const IDLE =
  "border-(--line-strong) bg-card text-neutral-800 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-800";
const ACTIVE = "border-primary-800 bg-primary-700 text-white";

function NavIcon({ icon }: { icon: AppIcon }) {
  const { pending } = useLinkStatus();
  return (
    <Icon
      icon={pending ? Loading03Icon : icon}
      className={cn("size-[1.125rem]", pending && "animate-spin")}
    />
  );
}

function NavCircle({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: AppIcon;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(CIRCLE, active ? ACTIVE : IDLE)}
    >
      <NavIcon icon={icon} />
      <span className="sr-only">{label}</span>
    </Link>
  );
}

export function AppBottomNav({
  items,
  more = [],
  config,
}: {
  items: readonly PortalNavItem[];
  more?: readonly PortalNavItem[];
  config: ShellConfig;
}) {
  const pathname = usePathname();
  if (items.length === 0) return null;
  const moreActive = [
    ...more,
    ...(config.account ? [{ href: config.account.href, home: false }] : []),
  ].some((item) => isActive(pathname, item, config.base));
  return (
    <nav
      aria-label={config.bottomLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-(--line-strong) bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-md items-center justify-around px-4">
        {items.map((item) => (
          <li key={item.href}>
            <NavCircle
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActive(pathname, item, config.base)}
            />
          </li>
        ))}
        <li>
          <MoreSheet items={more} config={config} active={moreActive} pathname={pathname} />
        </li>
      </ul>
    </nav>
  );
}

const SHEET_ROW =
  "flex min-h-12 w-full items-center gap-3 px-4 text-left text-[0.8125rem] font-medium transition-colors motion-safe:active:scale-[0.99]";

function MoreSheet({
  items,
  config,
  active,
  pathname,
}: {
  items: readonly PortalNavItem[];
  config: ShellConfig;
  active: boolean;
  pathname: string;
}) {
  const [open, setOpen] = useState(false);
  const dark = useRootFlag("tema", "gelap");
  const close = () => {
    setOpen(false);
  };
  const sheet = useRef<HTMLDivElement>(null);
  const swipe = useSwipeClose(sheet, close);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        title="Lainnya"
        className={cn(CIRCLE, active || open ? ACTIVE : IDLE)}
      >
        <Icon icon={MoreHorizontalIcon} className="size-[1.125rem]" />
        <span className="sr-only">Lainnya</span>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-neutral-950/45 supports-backdrop-filter:backdrop-blur-[2px] lg:hidden data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          ref={sheet}
          onPointerDownOutside={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          className="app-feel portal-layer fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-t-2xl border border-b-0 border-border bg-popover pb-[calc(env(safe-area-inset-bottom)+1rem)] text-popover-foreground shadow-xl outline-none lg:hidden data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom"
        >
          <div className="shrink-0 touch-none px-5 pt-3 pb-3" {...swipe}>
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-700"
            />
            <DialogPrimitive.Title className="text-base font-semibold">
              Lainnya
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Menu lain, akun, dan keluar
            </DialogPrimitive.Description>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
            {items.length > 0 ? (
              <nav aria-label="Menu lainnya">
                <ul className="grid grid-cols-4 gap-x-2 gap-y-4 pb-5">
                  {items.map((item) => {
                    const current = isActive(pathname, item, config.base);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={close}
                          aria-current={current ? "page" : undefined}
                          className="flex flex-col items-center gap-1.5 text-center"
                        >
                          <span className={cn(CIRCLE, "size-12", current ? ACTIVE : IDLE)}>
                            <NavIcon icon={item.icon} />
                          </span>
                          <span className="line-clamp-2 text-[0.6875rem] leading-tight font-medium">
                            {item.label}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            ) : null}
            <div className="divide-y divide-(--line-strong) overflow-hidden rounded-2xl border border-(--line-strong) bg-card">
              {config.account ? (
                <Link
                  href={config.account.href}
                  onClick={close}
                  className={cn(SHEET_ROW, "hover:bg-neutral-50 dark:hover:bg-neutral-800")}
                >
                  <Icon icon={UserCircleIcon} className="size-5" />
                  Akun saya
                </Link>
              ) : null}
              <div className={SHEET_ROW}>
                <Icon icon={dark ? Moon02Icon : Sun03Icon} className="size-5" />
                <span className="flex-1">Mode gelap</span>
                <ThemeSwitch dark={dark} />
              </div>
              <form action={config.logoutAction} method="post">
                <button
                  type="submit"
                  className={cn(
                    SHEET_ROW,
                    "text-danger-700 hover:bg-danger-50 dark:text-danger-300 dark:hover:bg-danger-950",
                  )}
                >
                  <Icon icon={Logout03Icon} className="size-5" />
                  Keluar
                </button>
              </form>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const subscribeRoot = (callback: () => void) => {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-tema", "data-rel"],
  });
  return () => {
    observer.disconnect();
  };
};

function useRootFlag(name: "tema" | "rel", on: string) {
  return useSyncExternalStore(
    subscribeRoot,
    () => document.documentElement.getAttribute(`data-${name}`) === on,
    () => false,
  );
}

function setRootFlag(name: "tema" | "rel", on: string, value: boolean) {
  const root = document.documentElement;
  if (value) root.setAttribute(`data-${name}`, on);
  else root.removeAttribute(`data-${name}`);
  try {
    localStorage.setItem(`kis-${name}`, value ? on : "");
  } catch {
    return;
  }
}

const RAIL_ROW =
  "flex items-center gap-3 rounded-full in-data-[rel=lebar]:w-full in-data-[rel=lebar]:pr-3";

function RailLink({
  href,
  label,
  icon,
  active,
}: {
  href: string;
  label: string;
  icon: AppIcon;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(
        RAIL_ROW,
        "group/rail transition-colors in-data-[rel=lebar]:hover:bg-neutral-100 dark:in-data-[rel=lebar]:hover:bg-neutral-800",
        active && "in-data-[rel=lebar]:bg-(--band-soft,var(--color-primary-50))",
      )}
    >
      <span className={cn(CIRCLE, "shrink-0", active ? ACTIVE : IDLE)}>
        <NavIcon icon={icon} />
      </span>
      <span className="rail-label truncate text-[0.8125rem] font-medium">{label}</span>
    </Link>
  );
}

function ThemeSwitch({ dark }: { dark: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Mode gelap"
      title={dark ? "Mode terang" : "Mode gelap"}
      onClick={() => {
        setRootFlag("tema", "gelap", !dark);
      }}
      className="hit-44 relative flex h-6 w-11 shrink-0 items-center rounded-full border border-(--line-strong) bg-gold-100 px-0.5 transition-colors dark:bg-info-900"
    >
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full border border-(--line-strong) bg-card transition-transform duration-200",
          dark && "translate-x-[1.125rem]",
        )}
      >
        <Icon icon={dark ? Moon02Icon : Sun03Icon} className="size-3" />
      </span>
    </button>
  );
}

function ThemeKnob() {
  const dark = useRootFlag("tema", "gelap");
  return (
    <div className={cn(RAIL_ROW, "justify-center in-data-[rel=lebar]:justify-start")}>
      <ThemeSwitch dark={dark} />
      <span aria-hidden="true" className="rail-label text-[0.8125rem] font-medium">
        {dark ? "Mode gelap" : "Mode terang"}
      </span>
    </div>
  );
}

function RailLogout({ action }: { action: string }) {
  return (
    <form action={action} method="post" className="flex w-full justify-center">
      <button
        type="submit"
        title="Keluar"
        className={cn(
          RAIL_ROW,
          "group/logout text-left transition-colors in-data-[rel=lebar]:hover:bg-danger-50 dark:in-data-[rel=lebar]:hover:bg-danger-950",
        )}
      >
        <span
          className={cn(
            CIRCLE,
            "shrink-0 border-(--line-strong) bg-card text-danger-700 group-hover/logout:bg-danger-50 dark:text-danger-300 dark:group-hover/logout:bg-danger-950",
          )}
        >
          <Icon icon={Logout03Icon} className="size-[1.125rem]" />
        </span>
        <span className="rail-label text-[0.8125rem] font-medium text-danger-700 dark:text-danger-300">
          Keluar
        </span>
      </button>
    </form>
  );
}

export function AppSidebarNav({
  items,
  config,
}: {
  items: readonly PortalNavItem[];
  config: ShellConfig;
}) {
  const pathname = usePathname();
  const wide = useRootFlag("rel", "lebar");
  if (items.length === 0) return null;
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-(--rail-w) flex-col items-center gap-2.5 border-r border-(--line-strong) bg-card pt-[env(safe-area-inset-top)] pb-4 transition-[width] duration-200 in-data-[rel=lebar]:items-stretch in-data-[rel=lebar]:px-3 lg:flex">
      <div className="flex h-14 shrink-0 items-center gap-3 in-data-[rel=lebar]:px-0">
        <Link href={config.base} aria-label={`Beranda ${config.brand}`} className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- ikon logo kecil dari folder brand, bukan konten */}
          <img
            src="/brand/pwa-192.png"
            alt=""
            width={40}
            height={40}
            className="size-10 rounded-full border border-(--line-strong)"
          />
        </Link>
        <span className="rail-label text-sm font-semibold">{config.brand}</span>
      </div>
      <button
        type="button"
        aria-expanded={wide}
        aria-label={wide ? "Ciutkan menu" : "Lebarkan menu"}
        title={wide ? "Ciutkan menu" : "Lebarkan menu"}
        onClick={() => {
          setRootFlag("rel", "lebar", !wide);
        }}
        className={cn(
          RAIL_ROW,
          "text-muted-foreground hover:text-foreground in-data-[rel=lebar]:pl-2.5",
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed border-neutral-400">
          <Icon icon={wide ? ArrowLeftDoubleIcon : ArrowRightDoubleIcon} className="size-4" />
        </span>
        <span className="rail-label text-xs font-medium">Ciutkan menu</span>
      </button>
      <span
        aria-hidden="true"
        className="w-8 border-t-2 border-dotted border-neutral-400 in-data-[rel=lebar]:w-full"
      />
      <nav
        aria-label={config.navLabel}
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto in-data-[rel=lebar]:items-stretch"
      >
        {items.map((item) => (
          <RailLink
            key={item.href}
            href={item.href}
            label={item.label}
            icon={item.icon}
            active={isActive(pathname, item, config.base)}
          />
        ))}
      </nav>
      <span
        aria-hidden="true"
        className="w-8 border-t-2 border-dotted border-neutral-400 in-data-[rel=lebar]:w-full"
      />
      {config.account ? (
        <RailLink
          href={config.account.href}
          label={config.account.railLabel}
          icon={Settings02Icon}
          active={isActive(pathname, { href: config.account.href, home: false }, config.base)}
        />
      ) : null}
      <ThemeKnob />
      <RailLogout action={config.logoutAction} />
    </aside>
  );
}

export function StickyHeader({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-(--line-strong) bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      {children}
    </header>
  );
}
