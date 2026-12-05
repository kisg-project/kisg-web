import { ATTENDANCE_KIND_LABEL, CLOCK_REQUEST_TIMEOUT_MS } from "@/config/attendance";
import { clockAction } from "../actions/attendance";
import { removeQueued, saveQueued, type QueuedClock } from "./clock-queue";

export type ClockOutcome =
  | {
      kind: "ok";
      result: {
        status: "ok";
        locationName: string | null;
        distance_m: number | null;
        late_minutes: number;
        early_minutes: number;
        clock_at: string;
        delayed: boolean;
        flexible: boolean;
      };
      photoPath: string;
    }
  | {
      kind: "di_luar_radius";
      locationName: string | null;
      distance: number;
      radius: number;
      photoPath: string;
    }
  | {
      kind: "wajah_tidak_cocok";
      photoPath: string;
      reason: "tidak_cocok" | "tidak_ada_wajah" | "banyak_wajah" | "wajah_terdaftar";
    }
  | { kind: "ditolak"; message: string }
  | { kind: "tertunda" };

class OfflineError extends Error {}

function photoUploadUrl(): string {
  return window.location.pathname.startsWith("/portal") ? "/portal/absensi/foto" : "/absensi/foto";
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new OfflineError("timeout"));
    }, CLOCK_REQUEST_TIMEOUT_MS);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(
          error instanceof Error ? new OfflineError(error.message) : new OfflineError("jaringan"),
        );
      },
    );
  });
}

async function uploadPhoto(item: QueuedClock): Promise<string> {
  const body = new FormData();
  body.set(
    "foto",
    new File([item.photo], "selfie.webp", { type: item.photo.type || "image/webp" }),
  );
  body.set("jenis", item.kind);
  const response = await withTimeout(fetch(photoUploadUrl(), { method: "POST", body }));
  const result = (await response.json().catch(() => null)) as
    { ok: true; path: string } | { ok: false; message: string } | null;
  if (response.status >= 500 || !result) throw new OfflineError("server");
  if (!result.ok) throw new Error(result.message);
  return result.path;
}

export async function sendClock(item: QueuedClock): Promise<ClockOutcome> {
  if (!navigator.onLine) return { kind: "tertunda" };
  try {
    let photoPath = item.photoPath;
    if (!photoPath) {
      photoPath = await uploadPhoto(item);
      await saveQueued({ ...item, photoPath }).catch(() => undefined);
    }
    const response = await withTimeout(
      clockAction({
        kind: item.kind,
        lat: item.lat,
        lng: item.lng,
        accuracy: item.accuracy,
        photoPath,
        clientId: item.clientId,
        capturedAt: item.capturedAt,
        liveness: item.liveness,
      }),
    );
    if (response.serverError) {
      await removeQueued(item.clientId).catch(() => undefined);
      return { kind: "ditolak", message: response.serverError };
    }
    const data = response.data;
    if (!data) {
      await removeQueued(item.clientId).catch(() => undefined);
      return {
        kind: "ditolak",
        message: `${ATTENDANCE_KIND_LABEL[item.kind]} gagal dikirim. Coba lagi.`,
      };
    }
    await removeQueued(item.clientId).catch(() => undefined);
    if (data.status === "perlu_daftar_wajah") {
      return { kind: "ditolak", message: "Foto wajah belum tersimpan. Ambil ulang foto." };
    }
    if (data.status === "wajah_tidak_cocok") {
      return { kind: "wajah_tidak_cocok", photoPath, reason: data.reason };
    }
    if (data.status === "di_luar_radius") {
      return {
        kind: "di_luar_radius",
        locationName: data.locationName,
        distance: data.distance_m,
        radius: data.radius_m,
        photoPath,
      };
    }
    return { kind: "ok", result: data, photoPath };
  } catch (error) {
    if (error instanceof OfflineError) return { kind: "tertunda" };
    await removeQueued(item.clientId).catch(() => undefined);
    return {
      kind: "ditolak",
      message: error instanceof Error ? error.message : "Absen gagal dikirim. Coba lagi.",
    };
  }
}

export async function withQueueLock<T>(work: () => Promise<T>): Promise<T | null> {
  if (typeof navigator.locks === "undefined") return work();
  return navigator.locks.request("kis-absensi-antrean", { ifAvailable: true }, async (lock) =>
    lock ? work() : null,
  );
}
