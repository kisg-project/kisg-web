"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/config/nav";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  const base = href.split("/").slice(0, 2).join("/");
  return pathname === href || pathname.startsWith(`${base}/`) || pathname === base;
}

export function DesktopNav({ items }: { items: readonly NavItem[] }) {
  return <NavLinks items={items} pathname={usePathname()} />;
}

function LinkGroup({
  items,
  pathname,
  className,
}: {
  items: readonly NavItem[];
  pathname: string;
  className?: string;
}) {
  return (
    <ul className={cn("flex h-full items-stretch gap-1 xl:gap-3", className)}>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.label} className="flex">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex items-center px-3 text-[0.9375rem] font-medium text-neutral-700 transition-colors duration-200 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-highlight after:transition-transform after:duration-300 hover:text-primary-950 hover:after:scale-x-100",
                active && "text-primary-950 after:scale-x-100",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinks({ items, pathname }: { items: readonly NavItem[]; pathname: string }) {
  const split = Math.ceil(items.length / 2);
  return (
    <nav aria-label="Navigasi utama" className="hidden h-full flex-1 justify-between lg:flex">
      <LinkGroup items={items.slice(0, split)} pathname={pathname} className="-ml-3" />
      <LinkGroup items={items.slice(split)} pathname={pathname} className="-mr-3" />
    </nav>
  );
}
