import { describe, expect, it, vi } from "vitest";
import { logExport } from "./audit";

type Client = Parameters<typeof logExport>[0];

function client(error: { message: string } | null) {
  const rpc = vi.fn(() => Promise.resolve({ data: null, error }));
  return { rpc, supabase: { rpc } as unknown as Client };
}

describe("logExport", () => {
  it("mencatat laporan dan rinciannya lewat RPC", async () => {
    const { rpc, supabase } = client(null);
    await logExport(supabase, "lead_crm", { format: "xlsx", rows: 3 });
    expect(rpc).toHaveBeenCalledWith("log_export", {
      p_report: "lead_crm",
      p_detail: { format: "xlsx", rows: 3 },
    });
  });

  it("ekspor dibatalkan kalau pencatatan gagal", async () => {
    const { supabase } = client({ message: "permission denied" });
    await expect(logExport(supabase, "lead_crm", {})).rejects.toThrow(
      "Ekspor gagal dicatat: permission denied",
    );
  });
});
