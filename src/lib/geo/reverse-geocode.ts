import "server-only";
import { z } from "zod";
import { env } from "@/env";
import { formatArea, nominatimAddress } from "./area";

const response = z.object({ address: nominatimAddress.optional() });

export async function areaName(lat: number, lng: number): Promise<string | null> {
  if (env.GEOCODER_MOCK === "1") return "Kelurahan Uji, Kecamatan Uji, Kota Uji";
  try {
    const url = new URL(env.GEOCODER_URL);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", lat.toFixed(5));
    url.searchParams.set("lon", lng.toFixed(5));
    url.searchParams.set("zoom", "16");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "id");
    const result = await fetch(url, {
      headers: { "User-Agent": "KIS-Operasional/1.0 (+https://kisgroup.co.id)" },
      signal: AbortSignal.timeout(6_000),
      cache: "no-store",
    });
    if (!result.ok) return null;
    const parsed = response.safeParse(await result.json());
    return parsed.success && parsed.data.address ? formatArea(parsed.data.address) : null;
  } catch {
    return null;
  }
}
