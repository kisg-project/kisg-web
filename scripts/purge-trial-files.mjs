import { createClient } from "@supabase/supabase-js";

const BUCKETS = ["attendance-photos", "work-attachments"];
const PAGE = 1000;

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const cutoff = process.env.CUTOFF_DATE;
if (!url || !key || !cutoff || !/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) {
  console.error("SUPABASE_URL, SUPABASE_SECRET_KEY, dan CUTOFF_DATE (YYYY-MM-DD) wajib diisi.");
  process.exit(1);
}

const storage = createClient(url, key, { auth: { persistSession: false } }).storage;

async function list(bucket, prefix) {
  const entries = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`Gagal membaca ${bucket}/${prefix}: ${error.message}`);
    entries.push(...data);
    if (data.length < PAGE) return entries;
  }
}

let total = 0;
for (const bucket of BUCKETS) {
  let removed = 0;
  for (const user of await list(bucket, "")) {
    if (user.id !== null) continue;
    for (const day of await list(bucket, user.name)) {
      if (day.id !== null || !/^\d{4}-\d{2}-\d{2}$/.test(day.name) || day.name >= cutoff) continue;
      const files = (await list(bucket, `${user.name}/${day.name}`))
        .filter((file) => file.id !== null)
        .map((file) => `${user.name}/${day.name}/${file.name}`);
      for (let i = 0; i < files.length; i += PAGE) {
        const { error } = await storage.from(bucket).remove(files.slice(i, i + PAGE));
        if (error) throw new Error(`Gagal menghapus di ${bucket}: ${error.message}`);
      }
      removed += files.length;
    }
  }
  console.log(`${bucket}: ${String(removed)} file sebelum ${cutoff} dihapus.`);
  total += removed;
}
console.log(`Total ${String(total)} file dihapus.`);
