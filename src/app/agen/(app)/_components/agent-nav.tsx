"use client";

import { DashboardSquare01Icon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { AppBottomNav, AppSidebarNav, type ShellConfig } from "@/components/shared/app-nav";
import type { PortalNavItem } from "@/config/portal-nav";

const AGENT: ShellConfig = {
  base: "/agen",
  brand: "Portal agen",
  navLabel: "Menu agen",
  bottomLabel: "Menu agen",
  account: null,
  logoutAction: "/agen/auth/keluar",
};

const ITEMS: PortalNavItem[] = [
  { href: "/agen", label: "Beranda", icon: DashboardSquare01Icon, home: true },
  { href: "/agen/akun", label: "Akun saya", icon: UserCircleIcon, home: false },
];

export function AgentSidebar() {
  return <AppSidebarNav items={ITEMS} config={AGENT} />;
}

export function AgentBottomNav() {
  return <AppBottomNav items={ITEMS} config={AGENT} />;
}
