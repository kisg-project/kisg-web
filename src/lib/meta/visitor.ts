import "server-only";
import { cookies, headers } from "next/headers";
import { CONSENT_COOKIE } from "@/config/meta";
import { clientIp } from "@/lib/security/rate-limit";
import type { MetaVisitor } from "./event";

const FBP = /^fb\.\d\.\d{10,16}\.\d{1,25}$/;
const FBC = /^fb\.\d\.\d{10,16}\.[A-Za-z0-9_-]{1,500}$/;

export async function metaConsentGiven(): Promise<boolean> {
  return (await cookies()).get(CONSENT_COOKIE)?.value === "terima";
}

export async function metaVisitor(fbclid?: string | null): Promise<MetaVisitor> {
  const [jar, list, ip] = await Promise.all([cookies(), headers(), clientIp()]);
  const fbp = jar.get("_fbp")?.value ?? null;
  const fbc = jar.get("_fbc")?.value ?? null;
  return {
    ip: ip === "tidak-diketahui" ? null : ip,
    userAgent: list.get("user-agent")?.slice(0, 400) ?? null,
    fbp: fbp && FBP.test(fbp) ? fbp : null,
    fbc: fbc && FBC.test(fbc) ? fbc : null,
    fbclid: fbclid && /^[A-Za-z0-9_-]{1,500}$/.test(fbclid) ? fbclid : null,
  };
}
