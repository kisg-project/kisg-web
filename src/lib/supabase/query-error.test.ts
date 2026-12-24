import { afterEach, describe, expect, it, vi } from "vitest";
import { handleContentError, retryTransient } from "./query-error";

describe("retryTransient", () => {
  it("mengulang saat deadlock lalu mengembalikan hasil berhasil", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: "40P01", message: "deadlock detected" } })
      .mockResolvedValueOnce({ data: 1, error: null });
    await expect(retryTransient(run)).resolves.toEqual({ data: 1, error: null });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("tidak mengulang error lain", async () => {
    const run = vi.fn().mockResolvedValue({ data: null, error: { code: "42501", message: "ditolak" } });
    await expect(retryTransient(run)).resolves.toMatchObject({ error: { code: "42501" } });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("berhenti setelah batas percobaan", async () => {
    const run = vi.fn().mockResolvedValue({ data: null, error: { code: "40001", message: "serialisasi" } });
    await expect(retryTransient(run, 3)).resolves.toMatchObject({ error: { code: "40001" } });
    expect(run).toHaveBeenCalledTimes(3);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("handleContentError", () => {
  it("melempar error di luar preview", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => handleContentError("banner", { code: "PGRST205", message: "x" }, [])).toThrow(
      "Gagal memuat banner: x",
    );
  });

  it("di preview, schema yang belum dimigrasi menghasilkan konten kosong", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(handleContentError("banner", { code: "PGRST205", message: "x" }, [])).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });

  it("di preview, error lain tetap dilempar", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(() => handleContentError("banner", { code: "42501", message: "ditolak" }, [])).toThrow();
    expect(() => handleContentError("banner", { message: "jaringan" }, [])).toThrow();
  });
});
