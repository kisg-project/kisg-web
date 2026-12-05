"use client";

import {
  Coins01Icon,
  DashboardSquare01Icon,
  Home04Icon,
  Image01Icon,
  Notification03Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons";
import { AppBottomNav, AppSidebarNav, type ShellConfig } from "@/components/shared/app-nav";
import type { PortalNavItem } from "@/config/portal-nav";

const AGENT: ShellConfig = {
  base: "/agen",
  brand: "Portal agen",
  navLabel: "Menu agen",
  bottomLabel: "Menu agen",
  account: { href: "/agen/akun", label: "Akun saya", railLabel: "Akun" },
  logoutAction: "/agen/auth/keluar",
};

const ITEMS: PortalNavItem[] = [
  { href: "/agen", label: "Beranda", icon: DashboardSquare01Icon, home: true },
  { href: "/agen/konsumen", label: "Konsumen saya", icon: UserMultiple02Icon, home: false },
  { href: "/agen/komisi", label: "Komisi saya", icon: Coins01Icon, home: false },
  { href: "/agen/unit", label: "Unit tersedia", icon: Home04Icon, home: false },
  { href: "/agen/materi", label: "Materi promosi", icon: Image01Icon, home: false },
  { href: "/agen/notifikasi", label: "Notifikasi", icon: Notification03Icon, home: false },
];

export function AgentSidebar() {
  return <AppSidebarNav items={ITEMS} config={AGENT} />;
}

export function AgentBottomNav() {
  return <AppBottomNav items={ITEMS.slice(0, 3)} more={ITEMS.slice(3)} config={AGENT} />;
}
