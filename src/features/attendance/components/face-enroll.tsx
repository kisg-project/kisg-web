"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Camera01Icon, Loading03Icon, SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { enrollFaceAction } from "../actions/attendance";
import { FaceCapture, type CapturedFace } from "./face-capture";

async function uploadEnrollPhoto(file: File): Promise<string> {
  const body = new FormData();
  body.set("foto", new File([file], "wajah.webp", { type: file.type || "image/webp" }));
  body.set("jenis", "daftar");
  const url = window.location.pathname.startsWith("/portal")
    ? "/portal/akun/foto-wajah"
    : "/akun/foto-wajah";
  const response = await fetch(url, { method: "POST", body });
  const result = (await response.json().catch(() => null)) as
    { ok: true; path: string } | { ok: false; message: string } | null;
  if (!result) throw new Error("Foto gagal diunggah. Periksa sinyal, lalu coba lagi.");
  if (!result.ok) throw new Error(result.message);
  return result.path;
}

export function FaceEnroll({ nextHref }: { nextHref: string }) {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [camera, setCamera] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enroll = useAction(enrollFaceAction, {
    onSuccess() {
      toast.success("Wajah terdaftar", { description: "Sekarang Anda bisa absen seperti biasa." });
      router.push(nextHref);
    },
    onError({ error: failure }) {
      setError(failure.serverError ?? "Wajah gagal didaftarkan. Coba lagi.");
    },
  });
  const busy = uploading || enroll.isExecuting;

  const onCaptured = useCallback(
    (face: CapturedFace) => {
      setCamera(false);
      setError(null);
      setUploading(true);
      uploadEnrollPhoto(face.file)
        .then((photoPath) => {
          enroll.execute({ photoPath, consent: true });
        })
        .catch((failure: unknown) => {
          setError(failure instanceof Error ? failure.message : "Foto gagal diunggah.");
        })
        .finally(() => {
          setUploading(false);
        });
    },
    [enroll],
  );
  const closeCamera = useCallback(() => {
    setCamera(false);
  }, []);

  return (
    <div className="grid gap-4">
      {camera ? (
        <FaceCapture title="Daftar wajah" onCaptured={onCaptured} onClose={closeCamera} />
      ) : null}
      <section aria-labelledby="persetujuan-wajah" className="grid gap-3 app-card p-4 sm:p-5">
        <h2 id="persetujuan-wajah" className="flex items-center gap-2 text-sm font-semibold">
          <Icon icon={SecurityCheckIcon} className="size-5 text-primary-700" />
          Persetujuan data wajah
        </h2>
        <div className="flex items-start gap-3">
          <Checkbox
            id="setuju-wajah"
            checked={consent}
            disabled={busy}
            onCheckedChange={(next) => {
              setConsent(next === true);
            }}
            className="mt-0.5 size-5"
          />
          <Label htmlFor="setuju-wajah" className="text-[0.8125rem] leading-relaxed font-normal">
            Saya setuju foto wajah saya dipakai untuk mencocokkan absensi. Sidik wajah disimpan
            terenkripsi dan dihapus saat akun nonaktif.
          </Label>
        </div>
      </section>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        size="lg"
        className="w-full"
        disabled={!consent || busy}
        onClick={() => {
          setError(null);
          setCamera(true);
        }}
      >
        <Icon
          icon={busy ? Loading03Icon : Camera01Icon}
          aria-hidden="true"
          className={busy ? "animate-spin" : undefined}
        />
        {busy ? "Mendaftarkan wajah" : "Buka kamera"}
      </Button>
    </div>
  );
}
