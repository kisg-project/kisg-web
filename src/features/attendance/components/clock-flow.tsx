"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import {
  Camera01Icon,
  CheckmarkCircle02Icon,
  CloudUploadIcon,
  Loading03Icon,
  Location01Icon,
  LocationOffline01Icon,
  RotateLeft01Icon,
  SentIcon,
  WifiDisconnected01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PauseLiveRefresh } from "@/components/shared/live-refresh";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ATTENDANCE_KIND_LABEL,
  CLOCK_RETRY_MS,
  MAX_CLOCK_DELAY_MIN,
  MAX_GPS_ACCURACY_M,
  type AttendanceKind,
  type AttendanceLiveness,
} from "@/config/attendance";
import { requestExceptionAction } from "../actions/attendance";
import { queueAvailable, saveQueued, type QueuedClock } from "../utils/clock-queue";
import { capturedAtIso } from "../utils/liveness";
import { sendClock, withQueueLock, type ClockOutcome } from "../utils/send-clock";
import { FaceCapture, warmFaceModel, type CapturedFace } from "./face-capture";

interface Position {
  lat: number;
  lng: number;
  accuracy: number;
}

type GeoState =
  | { status: "mencari" }
  | { status: "ditolak" }
  | { status: "tidak_didukung" }
  | { status: "siap"; position: Position };

const noSubscribe = () => () => undefined;

function useGeolocation(): GeoState {
  const supported = useSyncExternalStore(
    noSubscribe,
    () => "geolocation" in navigator,
    () => true,
  );
  const [state, setState] = useState<GeoState>({ status: "mencari" });
  useEffect(() => {
    if (!supported) return;
    const id = navigator.geolocation.watchPosition(
      (result) => {
        setState({
          status: "siap",
          position: {
            lat: result.coords.latitude,
            lng: result.coords.longitude,
            accuracy: result.coords.accuracy,
          },
        });
      },
      (error) => {
        setState({ status: error.code === error.PERMISSION_DENIED ? "ditolak" : "mencari" });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
    };
  }, [supported]);
  return supported ? state : { status: "tidak_didukung" };
}

function timeWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

interface Shot {
  clientId: string;
  file: File;
  preview: string;
  liveness: AttendanceLiveness;
  capturedAt: string;
}

type Phase =
  | { kind: "isi" }
  | { kind: "mengirim" }
  | { kind: "tertunda"; item: QueuedClock }
  | Exclude<ClockOutcome, { kind: "tertunda" }>;

export function ClockFlow({
  kind,
  homeHref,
  nextHref,
  enrollHref,
  serverNow,
}: {
  kind: AttendanceKind;
  homeHref: string;
  nextHref: string;
  enrollHref: string;
  serverNow: number;
}) {
  const geo = useGeolocation();
  const anchor = useRef<number | null>(null);
  const [camera, setCamera] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "isi" });
  const [reason, setReason] = useState("");
  const exception = useAction(requestExceptionAction);
  const label = ATTENDANCE_KIND_LABEL[kind];

  useEffect(() => {
    anchor.current = performance.now();
    if (process.env.NEXT_PUBLIC_E2E_FACE_STUB !== "1") void warmFaceModel().catch(() => undefined);
  }, []);

  const position = geo.status === "siap" ? geo.position : null;
  const accurate = position ? position.accuracy <= MAX_GPS_ACCURACY_M : false;

  const onCaptured = useCallback(
    (face: CapturedFace) => {
      setCamera(false);
      setPhase({ kind: "isi" });
      setShot({
        clientId: crypto.randomUUID(),
        file: face.file,
        preview: face.preview,
        liveness: face.liveness,
        capturedAt: capturedAtIso(
          serverNow,
          anchor.current ?? face.capturedPerf,
          face.capturedPerf,
        ),
      });
    },
    [serverNow],
  );
  const closeCamera = useCallback(() => {
    setCamera(false);
  }, []);

  const attempt = useCallback(async (item: QueuedClock) => {
    setPhase({ kind: "mengirim" });
    const outcome = (await withQueueLock(() => sendClock(item))) ?? { kind: "tertunda" as const };
    setPhase(outcome.kind === "tertunda" ? { kind: "tertunda", item } : outcome);
  }, []);

  async function submit() {
    if (!position || !shot) return;
    const item: QueuedClock = {
      clientId: shot.clientId,
      kind,
      ...position,
      capturedAt: shot.capturedAt,
      liveness: shot.liveness,
      photo: shot.file,
      photoPath: null,
    };
    if (queueAvailable()) await saveQueued(item).catch(() => undefined);
    await attempt(item);
  }

  const waiting = phase.kind === "tertunda" ? phase.item : null;
  useEffect(() => {
    if (!waiting) return;
    const retry = () => {
      void attempt(waiting);
    };
    window.addEventListener("online", retry);
    const timer = window.setInterval(retry, CLOCK_RETRY_MS);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, [waiting, attempt]);

  if (exception.result.data) {
    return (
      <div role="status" className="grid gap-4 rounded-3xl bg-warning-50 p-5 text-center">
        <PauseLiveRefresh />
        <p className="text-lg font-bold">Pengajuan terkirim</p>
        <p className="text-sm text-subtle-foreground">
          {label}{" "}
          {exception.input.cause === "wajah_tidak_cocok"
            ? "dengan wajah tidak cocok"
            : "di luar lokasi"}{" "}
          menunggu persetujuan atasan Anda.
        </p>
        <Button asChild>
          <Link href={homeHref}>Kembali ke absensi</Link>
        </Button>
      </div>
    );
  }

  if (phase.kind === "ok") {
    const result = phase.result;
    const late = kind === "masuk" ? result.late_minutes : result.early_minutes;
    const where = result.flexible
      ? "Lokasi fleksibel."
      : `${result.locationName ?? "Titik absensi"}, ${String(result.distance_m ?? 0)} m dari titik.`;
    return (
      <div role="status" className="grid gap-4 rounded-3xl bg-success-50 p-5 text-center">
        <PauseLiveRefresh />
        <Icon
          icon={CheckmarkCircle02Icon}
          aria-hidden="true"
          className="mx-auto size-12 text-success-600"
        />
        <p className="text-lg font-bold">
          {label} tercatat pukul {timeWib(result.clock_at)}
        </p>
        <p className="text-sm text-subtle-foreground">
          {where}
          {late > 0
            ? kind === "masuk"
              ? ` Terlambat ${String(late)} menit.`
              : ` Pulang ${String(late)} menit lebih awal.`
            : ""}
          {result.delayed ? " Terkirim tertunda karena sinyal." : ""}
        </p>
        <Button asChild size="lg">
          <Link href={nextHref}>Lanjut</Link>
        </Button>
      </div>
    );
  }

  const outside = phase.kind === "di_luar_radius" ? phase : null;
  const face = phase.kind === "wajah_tidak_cocok" ? phase : null;
  const needsEnroll = phase.kind === "perlu_daftar_wajah";
  const busy = phase.kind === "mengirim";

  return (
    <div className="grid gap-6">
      <PauseLiveRefresh />
      {camera ? <FaceCapture title={label} onCaptured={onCaptured} onClose={closeCamera} /> : null}

      <section aria-labelledby="langkah-lokasi" className="grid gap-2 app-card p-4 sm:p-5">
        <h2 id="langkah-lokasi" className="flex items-center gap-2 font-bold">
          {position && accurate ? (
            <Icon icon={Location01Icon} aria-hidden="true" className="size-5 text-success-600" />
          ) : (
            <Icon
              icon={LocationOffline01Icon}
              aria-hidden="true"
              className="size-5 text-muted-foreground"
            />
          )}
          1. Lokasi
        </h2>
        <p role="status" aria-live="polite" className="text-sm">
          {geo.status === "mencari" ? "Mencari lokasi GPS" : null}
          {geo.status === "ditolak"
            ? "Izinkan akses lokasi di browser, lalu muat ulang halaman."
            : null}
          {geo.status === "tidak_didukung" ? "Browser ini tidak mendukung lokasi GPS." : null}
          {position
            ? accurate
              ? `Lokasi ditemukan (akurasi ${String(Math.round(position.accuracy))} m).`
              : `Akurasi GPS ${String(Math.round(position.accuracy))} m. Tunggu sebentar atau pindah ke tempat terbuka.`
            : null}
        </p>
      </section>

      <section aria-labelledby="langkah-wajah" className="grid gap-3 app-card p-4 sm:p-5">
        <h2 id="langkah-wajah" className="font-bold">
          2. Foto wajah
        </h2>
        {shot ? (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau foto lokal (blob URL) */}
            <img
              src={shot.preview}
              alt="Foto absensi yang diambil"
              className="size-24 shrink-0 rounded-2xl object-cover"
            />
            <div className="grid gap-2">
              <p className="text-sm">
                {shot.liveness === "warna" ? "Wajah terverifikasi." : "Foto siap."}
              </p>
              {phase.kind === "isi" || phase.kind === "ditolak" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCamera(true);
                  }}
                >
                  <Icon icon={RotateLeft01Icon} aria-hidden="true" />
                  Ambil ulang
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={() => {
              setCamera(true);
            }}
          >
            <Icon icon={Camera01Icon} aria-hidden="true" />
            Buka kamera
          </Button>
        )}
      </section>

      {waiting ? (
        <section
          aria-labelledby="absen-tertunda"
          className="grid gap-3 rounded-3xl border border-info-300 bg-info-50 p-4 sm:p-5"
        >
          <h2 id="absen-tertunda" className="flex items-center gap-2 font-bold">
            <Icon icon={WifiDisconnected01Icon} aria-hidden="true" className="size-5" />
            Tersimpan di HP
          </h2>
          <p role="status" className="text-sm">
            {`${label} terkirim otomatis saat sinyal kembali. Jam foto ${timeWib(waiting.capturedAt)} dipakai kalau terkirim dalam ${String(MAX_CLOCK_DELAY_MIN)} menit.`}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void attempt(waiting);
            }}
          >
            <Icon icon={CloudUploadIcon} aria-hidden="true" />
            Kirim sekarang
          </Button>
        </section>
      ) : null}

      {outside ? (
        <section
          aria-labelledby="di-luar-lokasi"
          className="grid gap-3 rounded-3xl border border-warning-300 bg-warning-50 p-4 sm:p-5"
        >
          <h2 id="di-luar-lokasi" className="font-bold">
            Anda di luar radius absensi
          </h2>
          <p className="text-sm">
            Titik terdekat {outside.locationName ?? ""} berjarak {String(outside.distance)} m. Batas{" "}
            {String(outside.radius)} m. Kalau sedang bertugas di luar, ajukan absen di luar lokasi.
          </p>
          <div className="grid gap-1.5">
            <Label htmlFor="alasan-luar-lokasi">Alasan</Label>
            <Textarea
              id="alasan-luar-lokasi"
              rows={3}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            {exception.result.validationErrors?.reason?._errors?.[0] ? (
              <p className="text-sm text-destructive">
                {exception.result.validationErrors.reason._errors[0]}
              </p>
            ) : null}
          </div>
          {exception.result.serverError ? (
            <p role="alert" className="text-sm text-destructive">
              {exception.result.serverError}
            </p>
          ) : null}
          <Button
            type="button"
            disabled={exception.isExecuting || !position}
            onClick={() => {
              if (position) {
                exception.execute({ kind, ...position, photoPath: outside.photoPath, reason });
              }
            }}
          >
            <Icon icon={SentIcon} aria-hidden="true" />
            {exception.isExecuting ? "Mengirim" : "Ajukan absen di luar lokasi"}
          </Button>
        </section>
      ) : null}

      {face ? (
        <section
          aria-labelledby="wajah-tidak-cocok"
          className="grid gap-3 rounded-3xl border border-danger-300 bg-danger-50 p-4 sm:p-5 dark:bg-danger-950"
        >
          <h2 id="wajah-tidak-cocok" className="font-bold">
            Wajah tidak cocok
          </h2>
          <p className="text-sm">
            {face.reason === "tidak_cocok"
              ? "Wajah di foto tidak cocok dengan wajah terdaftar."
              : face.reason === "banyak_wajah"
                ? "Terlihat lebih dari satu wajah."
                : "Wajah tidak terlihat jelas."}{" "}
            Ambil ulang menghadap kamera di tempat terang, atau ajukan ke atasan.
          </p>
          <Button
            type="button"
            onClick={() => {
              setShot(null);
              setPhase({ kind: "isi" });
              setCamera(true);
            }}
          >
            <Icon icon={RotateLeft01Icon} aria-hidden="true" />
            Ambil ulang foto
          </Button>
          <div className="grid gap-1.5">
            <Label htmlFor="alasan-wajah">Alasan pengajuan</Label>
            <Textarea
              id="alasan-wajah"
              rows={3}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
            {exception.result.validationErrors?.reason?._errors?.[0] ? (
              <p className="text-sm text-destructive">
                {exception.result.validationErrors.reason._errors[0]}
              </p>
            ) : null}
          </div>
          {exception.result.serverError ? (
            <p role="alert" className="text-sm text-destructive">
              {exception.result.serverError}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            disabled={exception.isExecuting || !position}
            onClick={() => {
              if (position) {
                exception.execute({
                  kind,
                  ...position,
                  photoPath: face.photoPath,
                  reason,
                  cause: "wajah_tidak_cocok",
                });
              }
            }}
          >
            <Icon icon={SentIcon} aria-hidden="true" />
            {exception.isExecuting ? "Mengirim" : "Ajukan ke atasan"}
          </Button>
        </section>
      ) : null}

      {needsEnroll ? (
        <section
          aria-labelledby="perlu-daftar-wajah"
          className="grid gap-3 rounded-3xl border border-info-300 bg-info-50 p-4 sm:p-5 dark:bg-info-950"
        >
          <h2 id="perlu-daftar-wajah" className="font-bold">
            Daftarkan wajah dulu
          </h2>
          <p className="text-sm">
            Sekali saja, sekitar satu menit. Setelah itu absen seperti biasa.
          </p>
          <Button asChild>
            <Link href={enrollHref}>Daftarkan wajah</Link>
          </Button>
        </section>
      ) : null}

      {phase.kind === "ditolak" ? (
        <p role="alert" className="text-sm text-destructive">
          {phase.message}
        </p>
      ) : null}

      {outside || waiting || face || needsEnroll ? null : (
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={!position || !accurate || !shot || busy}
          onClick={() => {
            void submit();
          }}
        >
          {busy ? <Icon icon={Loading03Icon} aria-hidden="true" className="animate-spin" /> : null}
          {busy ? "Mengirim" : `Kirim ${label.toLowerCase()}`}
        </Button>
      )}
    </div>
  );
}
