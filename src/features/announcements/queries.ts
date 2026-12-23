import "server-only";
import type { AnnouncementFileType } from "@/config/announcements";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AnnouncementBoard,
  AnnouncementFile,
  AnnouncementReader,
  FeedAnnouncement,
  ManagedAnnouncement,
} from "./types";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

async function namesOf(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await createSupabaseAdminClient()
    .from("profiles")
    .select("id, full_name, email")
    .in("id", [...new Set(ids)]);
  fail("Nama pembuat", error);
  return new Map((data ?? []).map((row) => [row.id, row.full_name || row.email]));
}

async function filesOf(
  supabase: Client,
  ids: readonly string[],
): Promise<Map<string, AnnouncementFile[]>> {
  const map = new Map<string, AnnouncementFile[]>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from("announcement_files")
    .select("id, announcement_id, name, mime, size, path")
    .in("announcement_id", [...ids])
    .order("sort_order");
  fail("Lampiran", error);
  for (const row of data ?? []) {
    const list = map.get(row.announcement_id) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      mime: row.mime as AnnouncementFileType,
      size: row.size,
      path: row.path,
    });
    map.set(row.announcement_id, list);
  }
  return map;
}

async function feedOf(supabase: Client, limit: number) {
  const { data, error } = await supabase.rpc("my_announcements", { p_limit: limit });
  fail("Pengumuman", error);
  return data ?? [];
}

export async function getAnnouncementBoard(viewer: {
  id: string;
  canManage: boolean;
}): Promise<AnnouncementBoard> {
  const supabase = await createSupabaseServerClient();
  const [feedRows, managedRows, departments, locations] = await Promise.all([
    feedOf(supabase, 100),
    viewer.canManage
      ? supabase
          .from("announcements")
          .select(
            "id, title, body, audience, department_ids, roles, location_ids, must_read, publish_at, notified_at, withdrawn_at, created_by",
          )
          .order("publish_at", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
    viewer.canManage
      ? supabase.from("departments").select("id, name").is("deleted_at", null).order("sort_order")
      : Promise.resolve({ data: [], error: null }),
    viewer.canManage
      ? supabase
          .from("work_locations")
          .select("id, name")
          .is("deleted_at", null)
          .eq("is_active", true)
          .order("name")
      : Promise.resolve({ data: [], error: null }),
  ]);
  fail("Pengumuman", managedRows.error);
  fail("Departemen", departments.error);
  fail("Lokasi kerja", locations.error);
  const managed = managedRows.data ?? [];
  const ids = [...new Set([...feedRows.map((row) => row.id), ...managed.map((row) => row.id)])];
  const [files, names, stats] = await Promise.all([
    filesOf(supabase, ids),
    namesOf([...feedRows.map((row) => row.created_by), ...managed.map((row) => row.created_by)]),
    managed.length > 0
      ? supabase.rpc("announcement_stats", { p_ids: managed.map((row) => row.id) })
      : Promise.resolve({ data: [], error: null }),
  ]);
  fail("Tanda baca", stats.error);
  const statOf = new Map((stats.data ?? []).map((row) => [row.announcement_id, row]));
  return {
    viewerId: viewer.id,
    canManage: viewer.canManage,
    feed: feedRows.map((row): FeedAnnouncement => ({
      id: row.id,
      title: row.title,
      body: row.body,
      mustRead: row.must_read,
      publishAt: row.publish_at,
      authorName: names.get(row.created_by) ?? "Tanpa nama",
      readAt: row.read_at,
      files: files.get(row.id) ?? [],
    })),
    managed: managed.map((row): ManagedAnnouncement => ({
      id: row.id,
      title: row.title,
      body: row.body,
      audience: row.audience,
      departmentIds: row.department_ids,
      roles: row.roles,
      locationIds: row.location_ids,
      mustRead: row.must_read,
      publishAt: row.publish_at,
      notifiedAt: row.notified_at,
      withdrawnAt: row.withdrawn_at,
      authorName: names.get(row.created_by) ?? "Tanpa nama",
      files: files.get(row.id) ?? [],
      recipients: statOf.get(row.id)?.recipients ?? 0,
      reads: statOf.get(row.id)?.reads ?? 0,
    })),
    departments: departments.data ?? [],
    locations: locations.data ?? [],
  };
}

export async function getUnreadMandatory(): Promise<{ id: string; title: string; body: string }[]> {
  const supabase = await createSupabaseServerClient();
  const rows = await feedOf(supabase, 50);
  return rows
    .filter((row) => row.must_read && !row.read_at)
    .map((row) => ({ id: row.id, title: row.title, body: row.body }));
}

export async function getAnnouncementReaders(id: string): Promise<AnnouncementReader[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("announcement_readers", { p_id: id });
  fail("Daftar pembaca", error);
  return (data ?? []).map((row) => ({
    userId: row.user_id,
    fullName: row.full_name,
    nip: row.nip,
    readAt: row.read_at,
  }));
}
