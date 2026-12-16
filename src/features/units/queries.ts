import "server-only";
import type { UnitPosition, UnitStatus } from "@/config/units";
import { parseSiteplanPoints, type SiteplanImage, type SiteplanPoint } from "@/lib/siteplan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface StockUnit {
  id: string;
  projectId: string;
  projectName: string;
  code: string;
  cluster: string | null;
  block: string;
  number: string;
  unitTypeId: string | null;
  typeName: string | null;
  landArea: number | null;
  buildingArea: number | null;
  excessLandArea: number;
  position: UnitPosition;
  facing: string | null;
  price: number | null;
  status: UnitStatus;
  holdExpiresAt: string | null;
  heldBy: string | null;
  heldByName: string | null;
  holdNote: string | null;
  siteplanPoints: SiteplanPoint[] | null;
}

export interface UnitStock {
  units: StockUnit[];
  summary: Record<UnitStatus, number> & { inventoryValue: number };
  projects: { id: string; name: string; siteplan: SiteplanImage | null }[];
  types: { id: string; projectId: string; name: string }[];
  settings: {
    holdHours: number;
    maxHoldsPerPerson: number;
    bookingFee: number;
    bookingProofHours: number;
  };
}

export async function getUnitStock(filter: {
  projectId?: string;
  status?: UnitStatus;
}): Promise<UnitStock> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("units")
    .select(
      "id, project_id, code, cluster, block, number, unit_type_id, land_area, building_area, excess_land_area, position, facing, price, status, hold_expires_at, held_by, hold_note, siteplan_points",
    )
    .is("deleted_at", null)
    .order("block")
    .order("number");
  if (filter.projectId) query = query.eq("project_id", filter.projectId);
  const [units, projects, types, settings] = await Promise.all([
    query,
    supabase
      .from("projects")
      .select("id, name, siteplan_path, siteplan_width, siteplan_height")
      .is("deleted_at", null)
      .order("sort_order"),
    supabase
      .from("unit_types")
      .select("id, project_id, name")
      .is("deleted_at", null)
      .order("sort_order"),
    supabase
      .from("unit_settings")
      .select("hold_hours, max_holds_per_person, booking_fee, booking_proof_hours")
      .maybeSingle(),
  ]);
  if (units.error) throw new Error(`Stok unit gagal dimuat: ${units.error.message}`);
  const holders = [...new Set(units.data.flatMap((row) => (row.held_by ? [row.held_by] : [])))];
  const { data: people } = holders.length
    ? await supabase.from("profiles").select("id, full_name, email").in("id", holders)
    : { data: [] };
  const nameOf = new Map((people ?? []).map((row) => [row.id, row.full_name || row.email]));
  const projectName = new Map((projects.data ?? []).map((row) => [row.id, row.name]));
  const typeName = new Map((types.data ?? []).map((row) => [row.id, row.name]));
  const all: StockUnit[] = units.data.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    projectName: projectName.get(row.project_id) ?? "Proyek",
    code: row.code,
    cluster: row.cluster,
    block: row.block,
    number: row.number,
    unitTypeId: row.unit_type_id,
    typeName: row.unit_type_id ? (typeName.get(row.unit_type_id) ?? null) : null,
    landArea: row.land_area,
    buildingArea: row.building_area,
    excessLandArea: row.excess_land_area,
    position: row.position,
    facing: row.facing,
    price: row.price,
    status: row.status,
    holdExpiresAt: row.hold_expires_at,
    heldBy: row.held_by,
    heldByName: row.held_by ? (nameOf.get(row.held_by) ?? null) : null,
    holdNote: row.hold_note,
    siteplanPoints: parseSiteplanPoints(row.siteplan_points),
  }));
  const summary = { tersedia: 0, hold: 0, booking: 0, terjual: 0, inventoryValue: 0 };
  for (const unit of all) {
    summary[unit.status] += 1;
    if (unit.status === "tersedia" || unit.status === "hold")
      summary.inventoryValue += unit.price ?? 0;
  }
  return {
    units: filter.status ? all.filter((unit) => unit.status === filter.status) : all,
    summary,
    projects: (projects.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      siteplan:
        row.siteplan_path && row.siteplan_width && row.siteplan_height
          ? {
              url: supabase.storage.from("public-assets").getPublicUrl(row.siteplan_path).data
                .publicUrl,
              width: row.siteplan_width,
              height: row.siteplan_height,
            }
          : null,
    })),
    types: (types.data ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      name: row.name,
    })),
    settings: {
      holdHours: settings.data?.hold_hours ?? 24,
      maxHoldsPerPerson: settings.data?.max_holds_per_person ?? 3,
      bookingFee: settings.data?.booking_fee ?? 0,
      bookingProofHours: settings.data?.booking_proof_hours ?? 24,
    },
  };
}

export interface ManagedUnitType {
  id: string;
  projectId: string;
  projectName: string;
  name: string;
  landArea: number;
  buildingArea: number;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  priceFrom: number | null;
  showPrice: boolean;
  features: string[];
  materials: { label: string; value: string }[];
  priceIncludes: string[];
  priceExcludes: string[];
  floorPlan: SiteplanImage | null;
  unitCount: number;
}

function textList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
}

function materialList(value: unknown): { label: string; value: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) return [];
    const { label, value: text } = item as Record<string, unknown>;
    return typeof label === "string" && typeof text === "string" && label && text
      ? [{ label, value: text }]
      : [];
  });
}

export async function listUnitTypes(): Promise<{
  types: ManagedUnitType[];
  projects: { id: string; name: string }[];
}> {
  const supabase = await createSupabaseServerClient();
  const [types, projects, units] = await Promise.all([
    supabase
      .from("unit_types")
      .select(
        "id, project_id, name, land_area, building_area, bedrooms, bathrooms, floors, price_from, show_price, specs, floor_plan_path, floor_plan_width, floor_plan_height",
      )
      .is("deleted_at", null)
      .order("sort_order"),
    supabase.from("projects").select("id, name").is("deleted_at", null).order("sort_order"),
    supabase.from("units").select("unit_type_id").is("deleted_at", null),
  ]);
  if (types.error) throw new Error(`Tipe unit gagal dimuat: ${types.error.message}`);
  const projectName = new Map((projects.data ?? []).map((row) => [row.id, row.name]));
  const counts = new Map<string, number>();
  for (const row of units.data ?? []) {
    if (row.unit_type_id) counts.set(row.unit_type_id, (counts.get(row.unit_type_id) ?? 0) + 1);
  }
  return {
    projects: (projects.data ?? []).map((row) => ({ id: row.id, name: row.name })),
    types: types.data.map((row) => {
      const specs = typeof row.specs === "object" && !Array.isArray(row.specs) ? row.specs : {};
      return {
        id: row.id,
        projectId: row.project_id,
        projectName: projectName.get(row.project_id) ?? "Proyek",
        name: row.name,
        landArea: row.land_area,
        buildingArea: row.building_area,
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms,
        floors: row.floors,
        priceFrom: row.price_from,
        showPrice: row.show_price,
        features: textList(specs.features),
        materials: materialList(specs.materials),
        priceIncludes: textList(specs.price_includes),
        priceExcludes: textList(specs.price_excludes),
        floorPlan:
          row.floor_plan_path && row.floor_plan_width && row.floor_plan_height
            ? {
                url: supabase.storage.from("public-assets").getPublicUrl(row.floor_plan_path).data
                  .publicUrl,
                width: row.floor_plan_width,
                height: row.floor_plan_height,
              }
            : null,
        unitCount: counts.get(row.id) ?? 0,
      };
    }),
  };
}
