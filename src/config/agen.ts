import type { PortalAccess } from "./portal";
import type { AppRole } from "./roles";

export const AGENT_PUBLIC_PATHS = [
  "/agen/login",
  "/agen/lupa-password",
  "/agen/auth/confirm",
  "/agen/auth/keluar",
  "/agen/ditolak",
] as const;

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function agentAccess(
  pathname: string,
  roles: readonly AppRole[],
  signedIn: boolean,
): PortalAccess {
  if (AGENT_PUBLIC_PATHS.some((path) => matches(pathname, path))) return "public";
  if (!signedIn) return "login";
  return roles.includes("agen") ? "allowed" : "denied";
}

export function safeAgentPath(next: string | null | undefined): string {
  return next && /^\/agen(\/[\w\-/]*)?$/.test(next) && !next.startsWith("/agen/login")
    ? next
    : "/agen";
}
