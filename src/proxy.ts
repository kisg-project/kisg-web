import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { abBucket, AB_COOKIE, AB_COOKIE_MAX_AGE, isAbSeed, newAbSeed } from "@/lib/ab-test";
import { agentAccess } from "@/config/agen";
import { cmsAccess } from "@/config/cms";
import { hasPortalRole, isAppRole, type AppRole } from "@/config/roles";
import { portalAccess, ROLE_HOME, type PortalAccess } from "@/config/portal";
import {
  AGENT_PREFIX,
  CMS_PREFIX,
  PORTAL_PREFIX,
  resolveAgentRoute,
  resolveCmsRoute,
  resolvePortalRoute,
  toPublicPath,
} from "@/config/portal-host";

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const pathname = request.nextUrl.pathname;

  const cms = resolveCmsRoute({ host, pathname, cmsHost: process.env.CMS_HOST });
  if (cms.kind !== "passthrough") {
    const early = earlyResponse(cms, request);
    if (early) return early;
    if (cms.kind !== "cms") return NextResponse.next();
    return guard(request, {
      internalPath: cms.internalPath,
      onAppHost: cms.onCmsHost,
      prefix: CMS_PREFIX,
      access: (roles, signedIn) => cmsAccess(cms.internalPath, roles, signedIn),
      loginPath: "/cms/login",
      deniedPath: "/cms/ditolak",
      home: (roles) => (roles.includes("cms") ? "/cms" : null),
    });
  }

  const agent = resolveAgentRoute({ host, pathname, agentHost: process.env.AGENT_HOST });
  if (agent.kind !== "passthrough") {
    const early = earlyResponse(agent, request);
    if (early) return early;
    if (agent.kind !== "agen") return NextResponse.next();
    return guard(request, {
      internalPath: agent.internalPath,
      onAppHost: agent.onAgentHost,
      prefix: AGENT_PREFIX,
      access: (roles, signedIn) => agentAccess(agent.internalPath, roles, signedIn),
      loginPath: "/agen/login",
      deniedPath: "/agen/ditolak",
      home: (roles) => (roles.includes("agen") ? "/agen" : null),
      gate: async (supabase) => {
        const { data } = await supabase.rpc("agent_portal_enabled");
        return data === true;
      },
    });
  }

  const portal = resolvePortalRoute({ host, pathname, portalHost: process.env.PORTAL_HOST });
  if (portal.kind === "passthrough") return landingVariant(request) ?? NextResponse.next();
  const early = earlyResponse(portal, request);
  if (early) return early;
  if (portal.kind !== "portal") return NextResponse.next();
  return guard(request, {
    internalPath: portal.internalPath,
    onAppHost: portal.onPortalHost,
    prefix: PORTAL_PREFIX,
    access: (roles, signedIn) => portalAccess(portal.internalPath, roles, signedIn),
    loginPath: "/portal/login",
    deniedPath: "/portal/akses-ditolak",
    hiddenPath: "/portal/tidak-ditemukan",
    home: (roles) => {
      const [primary] = roles;
      return primary && hasPortalRole(roles) ? ROLE_HOME[primary] : null;
    },
  });
}

const LANDING_PATH = /^\/lp\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

function landingVariant(request: NextRequest): NextResponse | null {
  const slug = LANDING_PATH.exec(request.nextUrl.pathname)?.[1];
  if (!slug) return null;
  const existing = request.cookies.get(AB_COOKIE)?.value;
  const seed = isAbSeed(existing) ? existing : newAbSeed();
  const target = request.nextUrl.clone();
  target.pathname = `/lp/${slug}/${String(abBucket(seed, slug))}`;
  const response = NextResponse.rewrite(target);
  if (seed !== existing) {
    response.cookies.set(AB_COOKIE, seed, {
      maxAge: AB_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
    });
  }
  return response;
}

function earlyResponse(
  route: { kind: "not-found" } | { kind: "redirect"; location: string } | { kind: string },
  request: NextRequest,
): NextResponse | null {
  if (route.kind === "not-found") {
    return NextResponse.rewrite(new URL("/_portal-tidak-di-sini", request.url));
  }
  if (route.kind === "redirect" && "location" in route) {
    const destination = new URL(route.location, request.url);
    destination.search = request.nextUrl.search;
    return NextResponse.redirect(destination, 308);
  }
  return null;
}

interface GuardOptions {
  internalPath: string;
  onAppHost: boolean;
  prefix: string;
  access: (roles: AppRole[], signedIn: boolean) => PortalAccess;
  loginPath: string;
  deniedPath: string;
  hiddenPath?: string;
  home: (roles: AppRole[]) => string | null;
  gate?: (supabase: SupabaseClient<Database>) => Promise<boolean>;
}

async function guard(request: NextRequest, options: GuardOptions): Promise<NextResponse> {
  if (process.env.VERCEL_ENV === "preview") {
    return new NextResponse("Aplikasi tidak aktif di preview.", { status: 503 });
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return new NextResponse("Aplikasi belum dikonfigurasi untuk lingkungan ini.", { status: 503 });
  }

  const { internalPath, onAppHost, prefix } = options;
  const rewriteUrl = new URL(internalPath, request.url);
  rewriteUrl.search = request.nextUrl.search;
  const pass = () =>
    onAppHost ? NextResponse.rewrite(rewriteUrl, { request }) : NextResponse.next({ request });

  let response = pass();
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = pass();
        for (const { name, value, options: cookieOptions } of cookiesToSet) {
          response.cookies.set(name, value, cookieOptions);
        }
        for (const [header, value] of Object.entries(headers)) response.headers.set(header, value);
      },
    },
  });

  if (options.gate && !(await options.gate(supabase))) {
    return NextResponse.rewrite(new URL("/_portal-tidak-di-sini", request.url));
  }
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const roles = claimRoles(claims);
  const access = options.access(roles, Boolean(claims));

  const redirectTo = (internalTarget: string, params?: Record<string, string>) => {
    const destination = new URL(toPublicPath(internalTarget, onAppHost, prefix), request.url);
    for (const [name, value] of Object.entries(params ?? {}))
      destination.searchParams.set(name, value);
    const redirect = NextResponse.redirect(destination);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(header);
      if (value) redirect.headers.set(header, value);
    }
    return redirect;
  };

  if (access === "login") return redirectTo(options.loginPath, { next: internalPath });
  if (access === "denied") {
    if (options.hiddenPath && options.home(roles)) {
      const hidden = NextResponse.rewrite(new URL(options.hiddenPath, request.url), { request });
      for (const cookie of response.cookies.getAll()) hidden.cookies.set(cookie);
      return hidden;
    }
    return redirectTo(options.deniedPath);
  }
  if (internalPath === options.loginPath || internalPath === prefix) {
    const home = options.home(roles);
    if (home && home !== internalPath) return redirectTo(home);
  }
  return response;
}

function claimRoles(claims: Record<string, unknown> | undefined): AppRole[] {
  if (!claims || claims.is_active !== true) return [];
  const list = Array.isArray(claims.app_roles) ? claims.app_roles : [claims.app_role];
  return list.filter(isAppRole);
}

export const config = {
  matcher: [
    "/portal/:path*",
    "/cms/:path*",
    "/agen/:path*",
    "/lp/:slug",
    {
      source:
        "/((?!_next/static|_next/image|images/|brand/|vendor/|favicon.ico|robots.txt|sitemap.xml).*)",
      has: [{ type: "host", value: "company\\..*" }],
    },
    {
      source:
        "/((?!_next/static|_next/image|images/|brand/|vendor/|favicon.ico|robots.txt|sitemap.xml).*)",
      has: [{ type: "host", value: "cms\\..*" }],
    },
    {
      source:
        "/((?!_next/static|_next/image|images/|brand/|vendor/|favicon.ico|robots.txt|sitemap.xml).*)",
      has: [{ type: "host", value: "agen\\..*" }],
    },
  ],
};
