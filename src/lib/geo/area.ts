import { z } from "zod";

export const nominatimAddress = z
  .object({
    village: z.string().optional(),
    suburb: z.string().optional(),
    neighbourhood: z.string().optional(),
    hamlet: z.string().optional(),
    quarter: z.string().optional(),
    city_district: z.string().optional(),
    district: z.string().optional(),
    municipality: z.string().optional(),
    city: z.string().optional(),
    town: z.string().optional(),
    county: z.string().optional(),
    regency: z.string().optional(),
    state: z.string().optional(),
  })
  .partial();
export type NominatimAddress = z.infer<typeof nominatimAddress>;

export function formatArea(address: NominatimAddress): string | null {
  const parts = [
    address.village ?? address.suburb ?? address.neighbourhood ?? address.quarter ?? address.hamlet,
    address.city_district ?? address.district ?? address.municipality,
    address.city ?? address.town ?? address.regency ?? address.county,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  const unique = parts.filter(
    (part, index) =>
      parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index,
  );
  if (unique.length === 0) return address.state?.trim() || null;
  return unique.join(", ").slice(0, 200);
}

export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${String(lat)},${String(lng)}`;
}
