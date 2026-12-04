import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOCK_REQUEST_TIMEOUT_MS } from "@/config/attendance";
import type { QueuedClock } from "./clock-queue";

const queue = vi.hoisted(() => ({
  saveQueued: vi.fn(() => Promise.resolve()),
  removeQueued: vi.fn(() => Promise.resolve()),
}));
vi.mock("./clock-queue", () => queue);
const actions = vi.hoisted(() => ({ clockAction: vi.fn() }));
vi.mock("../actions/attendance", () => actions);

const { sendClock, withQueueLock } = await import("./send-clock");

const item: QueuedClock = {
  clientId: "5d3f1c2b-8a7e-4f6d-9c0b-1a2b3c4d5e6f",
  kind: "masuk",
  lat: -6.2,
  lng: 106.9,
  accuracy: 12,
  capturedAt: "2026-12-04T01:59:00.000Z",
  liveness: "warna",
  photo: new Blob(["foto"], { type: "image/webp" }),
  photoPath: null,
};

const okData = {
  status: "ok",
  record_id: "r",
  location_id: "l",
  distance_m: 3,
  late_minutes: 0,
  early_minutes: 0,
  clock_at: item.capturedAt,
  delayed: false,
  flexible: false,
  locationName: "Kantor Bekasi",
};

let fetcher: ReturnType<typeof vi.fn>;
const navigatorStub = { onLine: true, locks: undefined as unknown };

beforeEach(() => {
  fetcher = vi.fn(() =>
    Promise.resolve(Response.json({ ok: true, path: "u/2026-12-04/masuk-1.webp" })),
  );
  navigatorStub.onLine = true;
  navigatorStub.locks = undefined;
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("navigator", navigatorStub);
  vi.stubGlobal("window", {
    setTimeout: (handler: () => void, ms: number) => setTimeout(handler, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => {
      clearTimeout(id);
    },
    location: { pathname: "/portal/absensi/masuk" },
  });
  actions.clockAction.mockResolvedValue({ data: okData });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("sendClock", () => {
  it("offline langsung tertunda tanpa mengirim apa pun", async () => {
    navigatorStub.onLine = false;
    expect(await sendClock(item)).toEqual({ kind: "tertunda" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("unggah foto, simpan jalurnya di antrean, kirim absen, lalu hapus dari antrean", async () => {
    const outcome = await sendClock(item);
    expect(fetcher).toHaveBeenCalledWith("/portal/absensi/foto", expect.anything());
    expect(queue.saveQueued).toHaveBeenCalledWith({
      ...item,
      photoPath: "u/2026-12-04/masuk-1.webp",
    });
    expect(actions.clockAction).toHaveBeenCalledWith({
      kind: "masuk",
      lat: -6.2,
      lng: 106.9,
      accuracy: 12,
      photoPath: "u/2026-12-04/masuk-1.webp",
      clientId: item.clientId,
      capturedAt: item.capturedAt,
      liveness: "warna",
    });
    expect(queue.removeQueued).toHaveBeenCalledWith(item.clientId);
    expect(outcome).toMatchObject({ kind: "ok", photoPath: "u/2026-12-04/masuk-1.webp" });
  });

  it("foto yang sudah terunggah tidak diunggah ulang, alamat unggah di host portal", async () => {
    vi.stubGlobal("window", {
      setTimeout,
      clearTimeout,
      location: { pathname: "/absensi/masuk" },
    });
    await sendClock({ ...item, photoPath: "lama.webp" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(actions.clockAction).toHaveBeenCalledWith(
      expect.objectContaining({ photoPath: "lama.webp" }),
    );
    fetcher.mockClear();
    await sendClock(item);
    expect(fetcher).toHaveBeenCalledWith("/absensi/foto", expect.anything());
  });

  it("server sibuk atau jaringan putus saat unggah: tetap di antrean", async () => {
    fetcher.mockResolvedValueOnce(new Response("x", { status: 502 }));
    expect(await sendClock(item)).toEqual({ kind: "tertunda" });
    fetcher.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await sendClock(item)).toEqual({ kind: "tertunda" });
    fetcher.mockRejectedValueOnce("putus");
    expect(await sendClock(item)).toEqual({ kind: "tertunda" });
    expect(queue.removeQueued).not.toHaveBeenCalled();
  });

  it("foto ditolak server: keluar dari antrean dengan pesannya", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ ok: false, message: "Foto terlalu besar." }));
    expect(await sendClock(item)).toEqual({ kind: "ditolak", message: "Foto terlalu besar." });
    expect(queue.removeQueued).toHaveBeenCalledWith(item.clientId);
  });

  it("respons lama melewati batas waktu dianggap tertunda", async () => {
    vi.useFakeTimers();
    fetcher.mockReturnValueOnce(new Promise(() => undefined));
    const pending = sendClock(item);
    await vi.advanceTimersByTimeAsync(CLOCK_REQUEST_TIMEOUT_MS + 1);
    expect(await pending).toEqual({ kind: "tertunda" });
  });

  it("absen ditolak, kosong, atau di luar radius", async () => {
    actions.clockAction.mockResolvedValueOnce({ serverError: "Anda sudah clock in hari ini." });
    expect(await sendClock(item)).toEqual({
      kind: "ditolak",
      message: "Anda sudah clock in hari ini.",
    });
    actions.clockAction.mockResolvedValueOnce({});
    expect(await sendClock(item)).toEqual({
      kind: "ditolak",
      message: "Clock in gagal dikirim. Coba lagi.",
    });
    actions.clockAction.mockResolvedValueOnce({
      data: {
        status: "di_luar_radius",
        locationName: "Kantor Bekasi",
        distance_m: 1200,
        radius_m: 100,
      },
    });
    expect(await sendClock(item)).toEqual({
      kind: "di_luar_radius",
      locationName: "Kantor Bekasi",
      distance: 1200,
      radius: 100,
      photoPath: "u/2026-12-04/masuk-1.webp",
    });
  });

  it("aksi gagal karena jaringan tetap tertunda", async () => {
    actions.clockAction.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await sendClock({ ...item, photoPath: "lama.webp" })).toEqual({ kind: "tertunda" });
  });
});

describe("withQueueLock", () => {
  it("tanpa Web Locks langsung dijalankan", async () => {
    expect(await withQueueLock(() => Promise.resolve(7))).toBe(7);
  });

  it("antrean yang sedang dikirim tab lain dilewati", async () => {
    const request = vi.fn(
      (_name: string, _options: unknown, work: (lock: unknown) => Promise<unknown>) => work(null),
    );
    navigatorStub.locks = { request };
    expect(await withQueueLock(() => Promise.resolve(7))).toBeNull();
    request.mockImplementationOnce((_name, _options, work) => work({ name: "kunci" }));
    expect(await withQueueLock(() => Promise.resolve(8))).toBe(8);
    expect(request).toHaveBeenCalledWith(
      "kis-absensi-antrean",
      { ifAvailable: true },
      expect.any(Function),
    );
  });
});
