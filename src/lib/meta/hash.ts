import { createHash } from "node:crypto";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase();
  return value && value.includes("@") ? value : null;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (!digits) return null;
  const local = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return /^62\d{8,13}$/.test(local) ? local : null;
}

export function hashed(value: string | null): string[] | undefined {
  return value ? [sha256(value)] : undefined;
}

export function fbcFromClickId(fbclid: string | null | undefined, at: Date): string | null {
  const id = fbclid?.trim();
  return id ? `fb.1.${String(at.getTime())}.${id}` : null;
}
