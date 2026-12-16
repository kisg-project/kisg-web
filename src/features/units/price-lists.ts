import "server-only";
import { z } from "zod";
import type { PriceListStatus } from "@/config/price-lists";
import type { UnitStatus } from "@/config/units";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface PriceListView {
  id: string;
  projectId: string;
  version: number;
  name: string;
  effectiveAt: string;
  hookSurcharge: number;
  gardenSurcharge: number;
  excessLandPrice: number;
  note: string | null;
  status: PriceListStatus;
  submittedByName: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  appliedAt: string | null;
  items: { unitTypeId: string; typeName: string; basePrice: number }[];
  overrides: { unitId: string; unitCode: string; price: number }[];
}

export interface PriceListProject {
  id: string;
  name: string;
  types: { id: string; name: string; priceFrom: number | null }[];
  units: { id: string; code: string; status: UnitStatus; price: number | null }[];
}

export interface PriceHistoryRow {
  id: string;
  unitCode: string;
  projectName: string;
  oldPrice: number | null;
  newPrice: number | null;
  changedAt: string;
  source: string;
  changedByName: string | null;
}

export interface PriceListDetail {
  id: string;
  projectName: string;
  version: number;
  name: string;
  effectiveAt: string;
  hookSurcharge: number;
  gardenSurcharge: number;
  excessLandPrice: number;
  note: string | null;
  submittedByName: string | null;
  items: { typeName: string; oldPrice: number | null; newPrice: number }[];
  overrideCount: number;
  affectedUnits: number;
}

const detailItems = z.array(
  z.object({ type_name: z.string(), old_price: z.number().nullable(), new_price: z.number() }),
);

export async function listPriceLists(): Promise<{
  lists: PriceListView[];
  projects: PriceListProject[];
  history: PriceHistoryRow[];
}> {
  const supabase = await createSupabaseServerClient();
  const [lists, projects, types, units, history] = await Promise.all([
    supabase
      .from("price_lists")
      .select(
        "id, project_id, version, name, effective_at, hook_surcharge, garden_surcharge, excess_land_price, note, status, submitted_by, decided_by, decided_at, decision_note, applied_at",
      )
      .order("version", { ascending: false })
      .limit(100),
    supabase.from("projects").select("id, name").is("deleted_at", null).order("name"),
    supabase
      .from("unit_types")
      .select("id, project_id, name, price_from, sort_order")
      .is("deleted_at", null)
      .order("sort_order")
      .order("name"),
    supabase
      .from("units")
      .select("id, project_id, code, status, price")
      .is("deleted_at", null)
      .order("code"),
    supabase
      .from("unit_price_history")
      .select("id, unit_id, old_price, new_price, changed_at, price_list_id, changed_by")
      .order("changed_at", { ascending: false })
      .limit(30),
  ]);
  for (const result of [lists, projects, types, units, history]) {
    if (result.error) throw new Error(`Daftar harga gagal dimuat: ${result.error.message}`);
  }
  const listRows = lists.data ?? [];
  const ids = listRows.map((row) => row.id);
  const [items, overrides] = ids.length
    ? await Promise.all([
        supabase
          .from("price_list_items")
          .select("price_list_id, unit_type_id, base_price")
          .in("price_list_id", ids),
        supabase
          .from("price_list_overrides")
          .select("price_list_id, unit_id, price")
          .in("price_list_id", ids),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (items.error) throw new Error(`Harga tipe gagal dimuat: ${items.error.message}`);
  if (overrides.error) throw new Error(`Harga khusus gagal dimuat: ${overrides.error.message}`);
  const historyRows = history.data ?? [];
  const people = [
    ...new Set(
      [
        ...listRows.flatMap((row) => [row.submitted_by, row.decided_by]),
        ...historyRows.map((row) => row.changed_by),
      ].filter((id): id is string => Boolean(id)),
    ),
  ];
  const profiles = people.length
    ? await supabase.from("profiles").select("id, full_name").in("id", people)
    : { data: [], error: null };
  const nameOf = new Map((profiles.data ?? []).map((row) => [row.id, row.full_name]));
  const typeRows = types.data ?? [];
  const unitRows = units.data ?? [];
  const projectRows = projects.data ?? [];
  const typeName = new Map(typeRows.map((row) => [row.id, row.name]));
  const unitOf = new Map(unitRows.map((row) => [row.id, row]));
  const projectName = new Map(projectRows.map((row) => [row.id, row.name]));
  const listOf = new Map(listRows.map((row) => [row.id, row]));

  return {
    lists: listRows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      version: row.version,
      name: row.name,
      effectiveAt: row.effective_at,
      hookSurcharge: row.hook_surcharge,
      gardenSurcharge: row.garden_surcharge,
      excessLandPrice: row.excess_land_price,
      note: row.note,
      status: row.status,
      submittedByName: row.submitted_by ? (nameOf.get(row.submitted_by) ?? null) : null,
      decidedByName: row.decided_by ? (nameOf.get(row.decided_by) ?? null) : null,
      decidedAt: row.decided_at,
      decisionNote: row.decision_note,
      appliedAt: row.applied_at,
      items: items.data
        .filter((item) => item.price_list_id === row.id)
        .map((item) => ({
          unitTypeId: item.unit_type_id,
          typeName: typeName.get(item.unit_type_id) ?? "Tipe dihapus",
          basePrice: item.base_price,
        })),
      overrides: overrides.data
        .filter((item) => item.price_list_id === row.id)
        .map((item) => ({
          unitId: item.unit_id,
          unitCode: unitOf.get(item.unit_id)?.code ?? "Unit dihapus",
          price: item.price,
        }))
        .sort((a, b) => a.unitCode.localeCompare(b.unitCode, "id")),
    })),
    projects: projectRows.map((project) => ({
      id: project.id,
      name: project.name,
      types: typeRows
        .filter((row) => row.project_id === project.id)
        .map((row) => ({ id: row.id, name: row.name, priceFrom: row.price_from })),
      units: unitRows
        .filter((row) => row.project_id === project.id)
        .map((row) => ({ id: row.id, code: row.code, status: row.status, price: row.price })),
    })),
    history: historyRows.map((row) => {
      const unit = unitOf.get(row.unit_id);
      const list = row.price_list_id ? listOf.get(row.price_list_id) : undefined;
      return {
        id: row.id,
        unitCode: unit?.code ?? "Unit dihapus",
        projectName: unit ? (projectName.get(unit.project_id) ?? "") : "",
        oldPrice: row.old_price,
        newPrice: row.new_price,
        changedAt: row.changed_at,
        source: list ? `Daftar harga versi ${String(list.version)}` : "Diubah manual",
        changedByName: row.changed_by ? (nameOf.get(row.changed_by) ?? null) : null,
      };
    }),
  };
}

export async function getPriceListsByIds(ids: readonly string[]): Promise<PriceListDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("price_list_details", { p_ids: [...ids] });
  if (error) throw new Error(`Daftar harga gagal dimuat: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    projectName: row.project_name,
    version: row.version,
    name: row.name,
    effectiveAt: row.effective_at,
    hookSurcharge: row.hook_surcharge,
    gardenSurcharge: row.garden_surcharge,
    excessLandPrice: row.excess_land_price,
    note: row.note,
    submittedByName: row.submitted_by_name,
    items: detailItems.parse(row.items).map((item) => ({
      typeName: item.type_name,
      oldPrice: item.old_price,
      newPrice: item.new_price,
    })),
    overrideCount: row.override_count,
    affectedUnits: row.affected_units,
  }));
}

export async function getPriceListPreview(id: string): Promise<
  {
    unitId: string;
    unitCode: string;
    status: UnitStatus;
    typeName: string | null;
    oldPrice: number | null;
    newPrice: number | null;
  }[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("price_list_preview", { p_id: id });
  if (error) throw new Error(`Perbandingan harga gagal dimuat: ${error.message}`);
  return data.map((row) => ({
    unitId: row.unit_id,
    unitCode: row.unit_code,
    status: row.unit_status,
    typeName: row.type_name,
    oldPrice: row.old_price,
    newPrice: row.new_price,
  }));
}
