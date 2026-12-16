import "server-only";
import type { Json } from "@/lib/supabase/database.types";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export async function logExport(
  supabase: ServerClient,
  report: string,
  detail: Record<string, Json>,
): Promise<void> {
  const { error } = await supabase.rpc("log_export", { p_report: report, p_detail: detail });
  if (error) throw new Error(`Ekspor gagal dicatat: ${error.message}`);
}
