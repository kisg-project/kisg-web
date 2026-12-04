import { describe, expect, it } from "vitest";
import {
  resolveAgentRoute,
  resolveCmsRoute,
  resolvePortalRoute,
  toPublicPath,
} from "./portal-host";

const PORTAL = "company.kisgroup.co.id";

describe("resolvePortalRoute", () => {
  it("tanpa PORTAL_HOST, portal tetap di /portal pada host mana pun", () => {
    expect(
      resolvePortalRoute({
        host: "kisg-web.vercel.app",
        pathname: "/portal/crm",
        portalHost: undefined,
      }),
    ).toEqual({
      kind: "portal",
      internalPath: "/portal/crm",
      onPortalHost: false,
    });
    expect(
      resolvePortalRoute({ host: "kisgroup.co.id", pathname: "/proyek", portalHost: "" }),
    ).toEqual({
      kind: "passthrough",
    });
  });

  it("dengan PORTAL_HOST, /portal di website menjadi 404 dan halaman website tetap jalan", () => {
    expect(
      resolvePortalRoute({ host: "kisgroup.co.id", pathname: "/portal", portalHost: PORTAL }),
    ).toEqual({
      kind: "not-found",
    });
    expect(
      resolvePortalRoute({ host: "kisgroup.co.id", pathname: "/portal/login", portalHost: PORTAL }),
    ).toEqual({
      kind: "not-found",
    });
    expect(
      resolvePortalRoute({ host: "kisgroup.co.id", pathname: "/proyek", portalHost: PORTAL }),
    ).toEqual({
      kind: "passthrough",
    });
  });

  it("di host portal, path bersih di-rewrite ke route /portal", () => {
    expect(resolvePortalRoute({ host: PORTAL, pathname: "/", portalHost: PORTAL })).toEqual({
      kind: "portal",
      internalPath: "/portal",
      onPortalHost: true,
    });
    expect(
      resolvePortalRoute({ host: `${PORTAL}:443`, pathname: "/login", portalHost: PORTAL }),
    ).toEqual({
      kind: "portal",
      internalPath: "/portal/login",
      onPortalHost: true,
    });
  });

  it("di host portal, alamat lama /portal/... dialihkan ke alamat bersih", () => {
    expect(
      resolvePortalRoute({ host: PORTAL, pathname: "/portal/crm", portalHost: PORTAL }),
    ).toEqual({
      kind: "redirect",
      location: "/crm",
    });
    expect(resolvePortalRoute({ host: PORTAL, pathname: "/portal", portalHost: PORTAL })).toEqual({
      kind: "redirect",
      location: "/",
    });
  });

  it("huruf besar dan port pada host tidak memengaruhi hasil", () => {
    expect(
      resolvePortalRoute({ host: "Company.KISGroup.co.id:3000", pathname: "/", portalHost: PORTAL })
        .kind,
    ).toBe("portal");
  });
});

describe("toPublicPath", () => {
  it("hanya memotong awalan /portal di host portal", () => {
    expect(toPublicPath("/portal/akses-ditolak", true)).toBe("/akses-ditolak");
    expect(toPublicPath("/portal", true)).toBe("/");
    expect(toPublicPath("/portal/crm", false)).toBe("/portal/crm");
    expect(toPublicPath("/api/lamaran", true)).toBe("/api/lamaran");
  });
});

describe("resolveCmsRoute", () => {
  it("tanpa CMS_HOST: /cms di domain mana pun", () => {
    expect(
      resolveCmsRoute({ host: "kisgroup.co.id", pathname: "/cms/berita", cmsHost: undefined }),
    ).toEqual({ kind: "cms", internalPath: "/cms/berita", onCmsHost: false });
    expect(
      resolveCmsRoute({ host: "kisgroup.co.id", pathname: "/berita", cmsHost: undefined }),
    ).toEqual({ kind: "passthrough" });
  });

  it("dengan CMS_HOST: path bersih di host CMS, /cms di host lain 404", () => {
    const cmsHost = "cms.kisgroup.co.id";
    expect(resolveCmsRoute({ host: "cms.kisgroup.co.id", pathname: "/", cmsHost })).toEqual({
      kind: "cms",
      internalPath: "/cms",
      onCmsHost: true,
    });
    expect(
      resolveCmsRoute({ host: "cms.kisgroup.co.id", pathname: "/berita/baru", cmsHost }),
    ).toEqual({ kind: "cms", internalPath: "/cms/berita/baru", onCmsHost: true });
    expect(
      resolveCmsRoute({ host: "cms.kisgroup.co.id", pathname: "/cms/login", cmsHost }),
    ).toEqual({ kind: "redirect", location: "/login" });
    expect(resolveCmsRoute({ host: "kisgroup.co.id", pathname: "/cms", cmsHost })).toEqual({
      kind: "not-found",
    });
  });

  it("alamat publik CMS tanpa awalan di host CMS", () => {
    expect(toPublicPath("/cms/lowongan", true, "/cms")).toBe("/lowongan");
    expect(toPublicPath("/cms", true, "/cms")).toBe("/");
    expect(toPublicPath("/cms/lowongan", false, "/cms")).toBe("/cms/lowongan");
  });
});

describe("resolveAgentRoute", () => {
  it("tanpa AGENT_HOST: /agen di domain mana pun", () => {
    expect(
      resolveAgentRoute({ host: "kisgroup.co.id", pathname: "/agen/login", agentHost: undefined }),
    ).toEqual({ kind: "agen", internalPath: "/agen/login", onAgentHost: false });
    expect(
      resolveAgentRoute({ host: "kisgroup.co.id", pathname: "/agenda", agentHost: undefined }),
    ).toEqual({ kind: "passthrough" });
  });

  it("dengan AGENT_HOST: path bersih di host agen, /agen di host lain 404", () => {
    const agentHost = "agen.kisgroup.co.id";
    expect(resolveAgentRoute({ host: agentHost, pathname: "/", agentHost })).toEqual({
      kind: "agen",
      internalPath: "/agen",
      onAgentHost: true,
    });
    expect(resolveAgentRoute({ host: agentHost, pathname: "/agen/login", agentHost })).toEqual({
      kind: "redirect",
      location: "/login",
    });
    expect(
      resolveAgentRoute({ host: "company.kisgroup.co.id", pathname: "/agen", agentHost }),
    ).toEqual({
      kind: "not-found",
    });
  });
});
