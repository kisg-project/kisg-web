export const PORTAL_PREFIX = "/portal";
export const CMS_PREFIX = "/cms";
export const AGENT_PREFIX = "/agen";

type HostedRoute =
  | { kind: "passthrough" }
  | { kind: "not-found" }
  | { kind: "redirect"; location: string }
  | { kind: "app"; internalPath: string; onAppHost: boolean };

export type PortalRoute =
  | { kind: "passthrough" }
  | { kind: "not-found" }
  | { kind: "redirect"; location: string }
  | { kind: "portal"; internalPath: string; onPortalHost: boolean };

export type CmsRoute =
  | { kind: "passthrough" }
  | { kind: "not-found" }
  | { kind: "redirect"; location: string }
  | { kind: "cms"; internalPath: string; onCmsHost: boolean };

export type AgentRoute =
  | { kind: "passthrough" }
  | { kind: "not-found" }
  | { kind: "redirect"; location: string }
  | { kind: "agen"; internalPath: string; onAgentHost: boolean };

function hostname(value: string): string {
  return value.split(":")[0]?.toLowerCase() ?? "";
}

function isAppPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function resolveHosted(
  prefix: string,
  input: { host: string; pathname: string; appHost: string | undefined },
): HostedRoute {
  const { pathname } = input;
  const appHost = input.appHost ? hostname(input.appHost) : "";
  if (!appHost) {
    return isAppPath(pathname, prefix)
      ? { kind: "app", internalPath: pathname, onAppHost: false }
      : { kind: "passthrough" };
  }
  if (hostname(input.host) !== appHost) {
    return isAppPath(pathname, prefix) ? { kind: "not-found" } : { kind: "passthrough" };
  }
  if (isAppPath(pathname, prefix)) {
    return { kind: "redirect", location: toPublicPath(pathname, true, prefix) };
  }
  return {
    kind: "app",
    internalPath: pathname === "/" ? prefix : `${prefix}${pathname}`,
    onAppHost: true,
  };
}

export function resolvePortalRoute(input: {
  host: string;
  pathname: string;
  portalHost: string | undefined;
}): PortalRoute {
  const route = resolveHosted(PORTAL_PREFIX, { ...input, appHost: input.portalHost });
  return route.kind === "app"
    ? { kind: "portal", internalPath: route.internalPath, onPortalHost: route.onAppHost }
    : route;
}

export function resolveCmsRoute(input: {
  host: string;
  pathname: string;
  cmsHost: string | undefined;
}): CmsRoute {
  const route = resolveHosted(CMS_PREFIX, { ...input, appHost: input.cmsHost });
  return route.kind === "app"
    ? { kind: "cms", internalPath: route.internalPath, onCmsHost: route.onAppHost }
    : route;
}

export function resolveAgentRoute(input: {
  host: string;
  pathname: string;
  agentHost: string | undefined;
}): AgentRoute {
  const route = resolveHosted(AGENT_PREFIX, { ...input, appHost: input.agentHost });
  return route.kind === "app"
    ? { kind: "agen", internalPath: route.internalPath, onAgentHost: route.onAppHost }
    : route;
}

export function toPublicPath(
  internalPath: string,
  onAppHost: boolean,
  prefix: string = PORTAL_PREFIX,
): string {
  if (!onAppHost || !isAppPath(internalPath, prefix)) return internalPath;
  const rest = internalPath.slice(prefix.length);
  return rest === "" ? "/" : rest;
}
