import "server-only";
import type { AssetCategory, AssetCondition, AssetDisposal, AssetStatus } from "@/config/assets";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PHOTO_TTL = 10 * 60;

export interface AssetHandover {
  id: string;
  number: string;
  userId: string;
  holderName: string;
  handedAt: string;
  handedByName: string | null;
  conditionOut: AssetCondition;
  noteOut: string | null;
  acknowledgedAt: string | null;
  returnedAt: string | null;
  receivedByName: string | null;
  conditionIn: AssetCondition | null;
  noteIn: string | null;
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  category: AssetCategory;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  plateNumber: string | null;
  purchaseDate: string;
  purchasePrice: number;
  usefulLifeMonths: number;
  residualValue: number;
  location: string | null;
  condition: AssetCondition;
  status: AssetStatus;
  photoUrl: string | null;
  notes: string | null;
  disposalKind: AssetDisposal | null;
  disposedOn: string | null;
  disposalValue: number | null;
  disposalNote: string | null;
  monthlyDepreciation: number;
  bookValue: number;
  holder: {
    assignmentId: string;
    number: string;
    userId: string;
    name: string;
    handedAt: string;
    acknowledgedAt: string | null;
  } | null;
  handovers: AssetHandover[];
}

export interface AssetBoard {
  assets: Asset[];
  staff: { id: string; name: string }[];
}

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function loadAssets(supabase: Client, ids?: string[]): Promise<Asset[]> {
  let register = supabase
    .from("asset_register")
    .select(
      "id, code, name, category, brand, model, serial_number, plate_number, purchase_date, purchase_price, useful_life_months, residual_value, location, condition, status, photo_path, notes, disposal_kind, disposed_on, disposal_value, disposal_note, monthly_depreciation, book_value, assignment_id, assignment_number, holder_id, handed_at, acknowledged_at",
    )
    .order("code", { ascending: false })
    .limit(2000);
  if (ids)
    register = register.in("id", ids.length > 0 ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data: rows, error } = await register;
  fail("Aset", error);
  const assets = rows ?? [];
  const assetIds = assets.map((row) => row.id).filter((id): id is string => id !== null);
  const [handovers, people] = await Promise.all([
    assetIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("asset_assignments")
          .select(
            "id, asset_id, number, user_id, handed_at, handed_by, condition_out, note_out, acknowledged_at, returned_at, received_by, condition_in, note_in",
          )
          .in("asset_id", assetIds)
          .order("handed_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name").is("deleted_at", null),
  ]);
  fail("Serah terima aset", handovers.error);
  fail("Karyawan", people.error);
  const nameOf = new Map((people.data ?? []).map((row) => [row.id, row.full_name]));
  const paths = assets.map((row) => row.photo_path).filter((path): path is string => Boolean(path));
  const signed =
    paths.length === 0
      ? []
      : ((await supabase.storage.from("asset-photos").createSignedUrls(paths, PHOTO_TTL)).data ??
        []);
  const urlOf = new Map(signed.map((item) => [item.path, item.signedUrl]));
  const byAsset = new Map<string, AssetHandover[]>();
  for (const row of handovers.data ?? []) {
    const list = byAsset.get(row.asset_id) ?? [];
    list.push({
      id: row.id,
      number: row.number,
      userId: row.user_id,
      holderName: nameOf.get(row.user_id) ?? "",
      handedAt: row.handed_at,
      handedByName: row.handed_by ? (nameOf.get(row.handed_by) ?? null) : null,
      conditionOut: row.condition_out,
      noteOut: row.note_out,
      acknowledgedAt: row.acknowledged_at,
      returnedAt: row.returned_at,
      receivedByName: row.received_by ? (nameOf.get(row.received_by) ?? null) : null,
      conditionIn: row.condition_in,
      noteIn: row.note_in,
    });
    byAsset.set(row.asset_id, list);
  }
  return assets.flatMap((row) => {
    if (
      !row.id ||
      !row.code ||
      !row.name ||
      !row.category ||
      !row.purchase_date ||
      row.purchase_price === null ||
      row.useful_life_months === null ||
      row.residual_value === null ||
      !row.condition ||
      !row.status
    )
      return [];
    return [
      {
        id: row.id,
        code: row.code,
        name: row.name,
        category: row.category,
        brand: row.brand,
        model: row.model,
        serialNumber: row.serial_number,
        plateNumber: row.plate_number,
        purchaseDate: row.purchase_date,
        purchasePrice: row.purchase_price,
        usefulLifeMonths: row.useful_life_months,
        residualValue: row.residual_value,
        location: row.location,
        condition: row.condition,
        status: row.status,
        photoUrl: row.photo_path ? (urlOf.get(row.photo_path) ?? null) : null,
        notes: row.notes,
        disposalKind: row.disposal_kind,
        disposedOn: row.disposed_on,
        disposalValue: row.disposal_value,
        disposalNote: row.disposal_note,
        monthlyDepreciation: row.monthly_depreciation ?? 0,
        bookValue: row.book_value ?? row.purchase_price,
        holder:
          row.assignment_id && row.holder_id && row.assignment_number && row.handed_at
            ? {
                assignmentId: row.assignment_id,
                number: row.assignment_number,
                userId: row.holder_id,
                name: nameOf.get(row.holder_id) ?? "",
                handedAt: row.handed_at,
                acknowledgedAt: row.acknowledged_at,
              }
            : null,
        handovers: byAsset.get(row.id) ?? [],
      },
    ];
  });
}

export async function getAssetBoard(): Promise<AssetBoard> {
  const supabase = await createSupabaseServerClient();
  const [assets, people, roles] = await Promise.all([
    loadAssets(supabase),
    supabase
      .from("profiles")
      .select("id, full_name, is_active")
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  fail("Karyawan", people.error);
  fail("Role", roles.error);
  const staff = new Set(
    (roles.data ?? [])
      .filter((row) => row.role !== "cms" && row.role !== "agen")
      .map((row) => row.user_id),
  );
  return {
    assets,
    staff: (people.data ?? [])
      .filter((row) => row.is_active && staff.has(row.id))
      .map((row) => ({ id: row.id, name: row.full_name })),
  };
}

export async function listAssetsHeldBy(userId: string): Promise<Asset[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("asset_assignments")
    .select("asset_id")
    .eq("user_id", userId)
    .is("returned_at", null);
  fail("Aset dipegang", error);
  return loadAssets(
    supabase,
    (data ?? []).map((row) => row.asset_id),
  );
}

export interface DepreciationRow {
  period: string;
  depreciation: number;
  accumulated: number;
  bookValue: number;
}

export async function getDepreciationSchedule(assetId: string): Promise<DepreciationRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("asset_depreciation_schedule", { p_asset: assetId });
  fail("Jadwal penyusutan", error);
  return (data ?? []).map((row) => ({
    period: row.period,
    depreciation: row.depreciation,
    accumulated: row.accumulated,
    bookValue: row.book_value,
  }));
}
