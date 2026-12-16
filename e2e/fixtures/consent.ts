export function consentCookie(baseURL: string, value: "terima" | "tolak" = "tolak") {
  const url = new URL(baseURL);
  return {
    name: "kis_consent",
    value,
    domain: url.hostname,
    path: "/",
    expires: -1,
    httpOnly: false,
    secure: url.protocol === "https:",
    sameSite: "Lax" as const,
  };
}
