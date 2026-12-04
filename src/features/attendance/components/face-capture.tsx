"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera01Icon,
  Cancel01Icon,
  Loading03Icon,
  RotateLeft01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import {
  BLINK_CLOSED,
  BLINK_OPEN,
  BLINK_TIMEOUT_MS,
  FLASH_COLORS,
  FLASH_LABEL,
  FLASH_MAX_ATTEMPTS,
  FLASH_RGB,
  FLASH_SAMPLE_MS,
  FLASH_SETTLE_MS,
  MIN_FACE_WIDTH_RATIO,
  type AttendanceLiveness,
  type FlashColor,
} from "@/config/attendance";
import { compressImage } from "@/lib/image";
import { cn } from "@/lib/utils";
import { averageRgb, evaluateFlashes, shuffled, type Rgb } from "../utils/liveness";

type Step =
  | "memuat"
  | "izin_ditolak"
  | "gagal"
  | "tanpa_wajah"
  | "banyak_wajah"
  | "terlalu_jauh"
  | "kedip"
  | "warna"
  | "warna_ulang"
  | "mengambil";

const GUIDE: Record<Step, string> = {
  memuat: "Menyiapkan kamera",
  izin_ditolak: "Izinkan akses kamera di browser, lalu coba lagi.",
  gagal: "Kamera tidak bisa dipakai. Coba muat ulang halaman.",
  tanpa_wajah: "Arahkan wajah ke dalam bingkai.",
  banyak_wajah: "Pastikan hanya satu wajah di kamera.",
  terlalu_jauh: "Dekatkan wajah ke kamera.",
  kedip: "Berkedip sekali.",
  warna: "Tahan posisi, layar berganti warna.",
  warna_ulang: "Warna belum terbaca. Dekatkan wajah dan hindari cahaya terang dari belakang.",
  mengambil: "Menyimpan foto",
};

const FACE_STUB = process.env.NEXT_PUBLIC_E2E_FACE_STUB === "1";

interface Point {
  x: number;
  y: number;
}

interface Connection {
  start: number;
  end: number;
}

interface Landmarker {
  detectForVideo: (
    video: HTMLVideoElement,
    time: number,
  ) => {
    faceLandmarks: Point[][];
    faceBlendshapes: { categories: { categoryName: string; score: number }[] }[];
  };
}

interface FaceModel {
  landmarker: Landmarker;
  outline: Connection[];
}

let modelPromise: Promise<FaceModel> | null = null;

export function warmFaceModel(): Promise<FaceModel> {
  modelPromise ??= (async () => {
    const vision = await import("@mediapipe/tasks-vision");
    const files = await vision.FilesetResolver.forVisionTasks("/vendor/mediapipe/wasm");
    const landmarker = await vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/vendor/mediapipe/face_landmarker.task", delegate: "GPU" },
      runningMode: "VIDEO",
      numFaces: 2,
      outputFaceBlendshapes: true,
    });
    return {
      landmarker,
      outline: [
        ...vision.FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
        ...vision.FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
        ...vision.FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
        ...vision.FaceLandmarker.FACE_LANDMARKS_LIPS,
        ...vision.FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
        ...vision.FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
      ],
    };
  })().catch((error: unknown) => {
    modelPromise = null;
    throw error;
  });
  return modelPromise;
}

function blinkScore(categories: { categoryName: string; score: number }[]): number {
  const left = categories.find((item) => item.categoryName === "eyeBlinkLeft")?.score ?? 0;
  const right = categories.find((item) => item.categoryName === "eyeBlinkRight")?.score ?? 0;
  return Math.min(left, right);
}

function faceBox(face: Point[]) {
  const xs = face.map((point) => point.x);
  const ys = face.map((point) => point.y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

function sampleFace(video: HTMLVideoElement, face: Point[], canvas: HTMLCanvasElement): Rgb {
  const box = faceBox(face);
  const width = (box.right - box.left) * 0.5;
  const height = (box.bottom - box.top) * 0.4;
  const x = (box.left + (box.right - box.left) * 0.25) * video.videoWidth;
  const y = (box.top + (box.bottom - box.top) * 0.35) * video.videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [0, 0, 0];
  context.drawImage(
    video,
    x,
    y,
    width * video.videoWidth,
    height * video.videoHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return averageRgb(context.getImageData(0, 0, canvas.width, canvas.height).data);
}

function drawOutline(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  face: Point[] | null,
  outline: Connection[],
  color: string,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.clearRect(0, 0, width, height);
  if (!face || video.videoWidth === 0) return;
  const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const offsetX = (width - video.videoWidth * scale) / 2;
  const offsetY = (height - video.videoHeight * scale) / 2;
  const at = (point: Point): [number, number] => [
    width - (offsetX + point.x * video.videoWidth * scale),
    offsetY + point.y * video.videoHeight * scale,
  ];
  context.strokeStyle = color;
  context.lineWidth = 1.25;
  context.beginPath();
  for (const { start, end } of outline) {
    const from = face[start];
    const to = face[end];
    if (!from || !to) continue;
    const [x1, y1] = at(from);
    const [x2, y2] = at(to);
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
  }
  context.stroke();
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });

export interface CapturedFace {
  file: File;
  preview: string;
  liveness: AttendanceLiveness;
  capturedPerf: number;
}

export function FaceCapture({
  title,
  onCaptured,
  onClose,
}: {
  title: string;
  onCaptured: (face: CapturedFace) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const outlineRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [step, setStep] = useState<Step>("memuat");
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const [order, setOrder] = useState<FlashColor[]>([...FLASH_COLORS]);
  const [flash, setFlash] = useState<FlashColor | null>(null);
  const [done, setDone] = useState<FlashColor[]>([]);

  const stop = useCallback(() => {
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
  }, []);

  const snapshot = useCallback(async (): Promise<{ blob: Blob; at: number } | null> => {
    const video = videoRef.current;
    if (!video) return null;
    const at = performance.now();
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });
    return blob ? { blob, at } : null;
  }, []);

  const finish = useCallback(
    async (shot: { blob: Blob; at: number }, liveness: AttendanceLiveness) => {
      setStep("mengambil");
      setFlash(null);
      stop();
      const compressed = await compressImage(
        new File([shot.blob], "selfie.jpg", { type: "image/jpeg" }),
        "attendance",
      );
      onCaptured({
        file: compressed.file,
        preview: URL.createObjectURL(compressed.file),
        liveness,
        capturedPerf: shot.at,
      });
    },
    [onCaptured, stop],
  );

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    const run = { cancelled: false };
    const cancelled = () => run.cancelled;
    let frame = 0;
    const sampler = document.createElement("canvas");
    sampler.width = 24;
    sampler.height = 24;

    async function start() {
      setStep("memuat");
      setSlow(false);
      setFlash(null);
      setDone([]);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled()) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
      } catch (error) {
        setStep(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "izin_ditolak"
            : "gagal",
        );
        return;
      }

      if (FACE_STUB) {
        setStep("kedip");
        return;
      }

      let model: FaceModel;
      try {
        model = await warmFaceModel();
      } catch {
        setStep("gagal");
        return;
      }
      if (cancelled()) return;

      const lineColor = getComputedStyle(document.documentElement)
        .getPropertyValue("--color-primary-300")
        .trim();
      const detect = () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return null;
        const result = model.landmarker.detectForVideo(video, performance.now());
        const faces = result.faceLandmarks;
        const face = faces.length === 1 ? (faces[0] ?? null) : null;
        if (outlineRef.current) {
          drawOutline(outlineRef.current, video, face, model.outline, lineColor || "white");
        }
        return { faces, face, blink: blinkScore(result.faceBlendshapes[0]?.categories ?? []) };
      };

      const runColors = async (shot: { blob: Blob; at: number }) => {
        const sequence = shuffled(FLASH_COLORS);
        for (let round = 0; round < FLASH_MAX_ATTEMPTS; round += 1) {
          setOrder(sequence);
          setDone([]);
          setStep("warna");
          const samples: Partial<Record<FlashColor, Rgb>> = {};
          for (const color of sequence) {
            if (cancelled()) return;
            setFlash(color);
            await wait(FLASH_SETTLE_MS);
            const readings: Rgb[] = [];
            const until = performance.now() + FLASH_SAMPLE_MS;
            while (performance.now() < until) {
              const seen = detect();
              const video = videoRef.current;
              if (seen?.face && video) readings.push(sampleFace(video, seen.face, sampler));
              await new Promise((resolve) => requestAnimationFrame(resolve));
            }
            if (readings.length > 0) {
              samples[color] = [0, 1, 2].map(
                (channel) =>
                  readings.reduce((sum, item) => sum + (item[channel] ?? 0), 0) / readings.length,
              ) as unknown as Rgb;
            }
            setDone((items) => [...items, color]);
          }
          setFlash(null);
          const complete = FLASH_COLORS.every((color) => samples[color]);
          if (complete && evaluateFlashes(samples as Record<FlashColor, Rgb>).passed) {
            await finish(shot, "warna");
            return;
          }
          if (round < FLASH_MAX_ATTEMPTS - 1) {
            setStep("warna_ulang");
            await wait(1_500);
          }
        }
        await finish(shot, "kedip");
      };

      let closedSeen = false;
      const startedAt = performance.now();
      const loop = () => {
        if (cancelled()) return;
        const seen = detect();
        if (seen) {
          const { faces, face } = seen;
          if (faces.length === 0) {
            setStep("tanpa_wajah");
            closedSeen = false;
          } else if (faces.length > 1 || !face) {
            setStep("banyak_wajah");
            closedSeen = false;
          } else {
            const box = faceBox(face);
            if (box.right - box.left < MIN_FACE_WIDTH_RATIO) {
              setStep("terlalu_jauh");
              closedSeen = false;
            } else {
              setStep("kedip");
              if (seen.blink > BLINK_CLOSED) closedSeen = true;
              else if (closedSeen && seen.blink < BLINK_OPEN) {
                void snapshot().then((shot) => {
                  if (!shot) setStep("gagal");
                  else void runColors(shot);
                });
                return;
              }
            }
          }
          if (performance.now() - startedAt > BLINK_TIMEOUT_MS) setSlow(true);
        }
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    }

    void start();
    return () => {
      run.cancelled = true;
      cancelAnimationFrame(frame);
      stop();
    };
  }, [attempt, finish, snapshot, stop]);

  const ready = step === "kedip" || step === "warna";
  const busy = step === "memuat" || step === "mengambil";
  const shade = flash ? `rgb(${FLASH_RGB[flash].join(" ")} / 0.94)` : "rgb(0 0 0 / 0.58)";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Kamera ${title.toLowerCase()}`}
      className="fixed inset-0 z-[70] overflow-hidden bg-black text-white"
    >
      <video
        ref={videoRef}
        playsInline
        muted
        aria-label="Tampilan kamera depan"
        className="absolute inset-0 size-full -scale-x-100 object-cover"
      />
      <canvas
        ref={outlineRef}
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 size-full opacity-70 transition-opacity",
          flash ? "opacity-0" : null,
        )}
      />

      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div
          aria-hidden="true"
          className="relative aspect-[3/4] max-h-[58dvh] w-[min(72vw,22rem)] rounded-[50%] transition-[box-shadow] duration-150"
          style={{ boxShadow: `0 0 0 200vmax ${shade}` }}
        >
          <span
            className={cn(
              "absolute inset-0 rounded-[50%] border-2 transition-colors duration-200",
              ready ? "border-primary-300" : "border-white/60",
            )}
          />
          <span className="absolute inset-0 overflow-hidden rounded-[50%]">
            {ready && !flash ? (
              <span className="face-scan-line absolute inset-x-0 h-16 bg-linear-to-b from-transparent via-primary-300/45 to-transparent motion-reduce:hidden" />
            ) : null}
          </span>
          {(
            [
              "top-0 left-0 border-t-2 border-l-2 rounded-tl-2xl",
              "top-0 right-0 border-t-2 border-r-2 rounded-tr-2xl",
              "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl",
              "bottom-0 right-0 border-b-2 border-r-2 rounded-br-2xl",
            ] as const
          ).map((corner) => (
            <span
              key={corner}
              className={cn(
                "absolute -m-4 size-8 transition-colors duration-200",
                corner,
                ready ? "border-primary-300" : "border-white/80",
              )}
            />
          ))}
        </div>
      </div>

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="rounded-full bg-black/45 px-3 py-1.5 text-sm font-semibold">{title}</p>
        <button
          ref={closeRef}
          type="button"
          aria-label="Tutup kamera"
          onClick={onClose}
          className="hit-44 grid size-10 place-items-center rounded-full bg-black/45 transition-colors hover:bg-black/65 motion-safe:active:scale-95"
        >
          <Icon icon={Cancel01Icon} size={20} />
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 grid gap-3 px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <ul aria-label="Cek warna wajah" className="flex items-center justify-center gap-3">
          {order.map((color) => {
            const active = flash === color;
            const finished = done.includes(color) && !active;
            return (
              <li key={color} className="grid place-items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    "block size-3.5 rounded-full ring-2 ring-white/70 transition-[transform,opacity] duration-200",
                    active ? "scale-150 opacity-100 motion-safe:animate-pulse" : null,
                    finished ? "opacity-100" : null,
                    !active && !finished ? "opacity-35" : null,
                  )}
                  style={{ backgroundColor: `rgb(${FLASH_RGB[color].join(" ")})` }}
                />
                <span className="sr-only">
                  {`${FLASH_LABEL[color]} ${finished ? "selesai" : active ? "sedang dicek" : "menunggu"}`}
                </span>
              </li>
            );
          })}
        </ul>
        <p
          role="status"
          aria-live="polite"
          className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl bg-black/55 px-4 py-2.5 text-center text-sm font-semibold"
        >
          {busy ? (
            <Icon
              icon={Loading03Icon}
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
            />
          ) : null}
          {step === "warna" && flash ? `${GUIDE.warna} ${FLASH_LABEL[flash]}.` : GUIDE[step]}
        </p>
        {slow && step !== "warna" && step !== "mengambil" ? (
          <p className="mx-auto max-w-sm text-center text-xs text-white/85">
            Belum terdeteksi. Cari tempat yang lebih terang dan tatap kamera.
          </p>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2">
          {FACE_STUB && step === "kedip" ? (
            <Button
              type="button"
              onClick={() => {
                void snapshot().then((shot) => {
                  if (shot) void finish(shot, "kedip");
                });
              }}
            >
              <Icon icon={Camera01Icon} aria-hidden="true" />
              Ambil foto (mode uji)
            </Button>
          ) : null}
          {step === "izin_ditolak" || step === "gagal" ? (
            <Button
              type="button"
              variant="outline"
              className="text-foreground"
              onClick={() => {
                setAttempt((value) => value + 1);
              }}
            >
              <Icon icon={RotateLeft01Icon} aria-hidden="true" />
              Coba lagi
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
