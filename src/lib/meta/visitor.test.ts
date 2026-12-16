import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const headerValues = new Map<string, string>();
let ip = "203.0.113.5";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    }),
  headers: () => Promise.resolve({ get: (name: string) => headerValues.get(name) ?? null }),
}));
vi.mock("@/lib/security/rate-limit", () => ({ clientIp: () => Promise.resolve(ip) }));

const { metaConsentGiven, metaVisitor } = await import("./visitor");

beforeEach(() => {
  jar.clear();
  headerValues.clear();
  ip = "203.0.113.5";
});

describe("metaVisitor", () => {
  it("persetujuan hanya dari cookie terima", async () => {
    expect(await metaConsentGiven()).toBe(false);
    jar.set("kis_consent", "tolak");
    expect(await metaConsentGiven()).toBe(false);
    jar.set("kis_consent", "terima");
    expect(await metaConsentGiven()).toBe(true);
  });

  it("membawa cookie Meta yang sah, IP, dan user agent", async () => {
    jar.set("_fbp", "fb.1.1700000000000.123456789");
    jar.set("_fbc", "fb.1.1700000000000.AbC_12-x");
    headerValues.set("user-agent", "Mozilla/5.0");
    expect(await metaVisitor("klik_1")).toEqual({
      ip: "203.0.113.5",
      userAgent: "Mozilla/5.0",
      fbp: "fb.1.1700000000000.123456789",
      fbc: "fb.1.1700000000000.AbC_12-x",
      fbclid: "klik_1",
    });
  });

  it("nilai tidak sah dibuang", async () => {
    jar.set("_fbp", "<script>");
    jar.set("_fbc", "fb.1.x.y");
    ip = "tidak-diketahui";
    expect(await metaVisitor("klik iklan")).toEqual({
      ip: null,
      userAgent: null,
      fbp: null,
      fbc: null,
      fbclid: null,
    });
  });
});
