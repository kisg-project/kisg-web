"use client";

import { useCallback, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import {
  browserSupportsWebAuthn,
  startAuthentication,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/browser";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { PasswordField } from "@/components/shared/password-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ApprovalDecision, ApprovalDocType } from "@/config/approvals";
import { FaceCapture, type CapturedFace } from "@/features/attendance/client";
import { signatureOptionsAction } from "../actions/signature";
import {
  Cancel01Icon,
  FaceIdIcon,
  FingerPrintIcon,
  Key01Icon,
  SecurityBlockIcon,
  SecurityCheckIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export interface SignedDecision {
  method: "biometrik" | "cadangan" | "wajah";
  password?: string;
  photoPath?: string;
  response?: AuthenticationResponseJSON;
  note?: string;
  lat?: number;
  lng?: number;
}

type Mode = "sidik" | "wajah" | "password";

const MODE_COPY: Record<Mode, { description: string; busy: string; switchLabel: string }> = {
  sidik: {
    description: "Konfirmasi dengan sidik jari.",
    busy: "Menunggu sidik jari",
    switchLabel: "Pakai sidik jari",
  },
  wajah: {
    description: "Konfirmasi dengan foto wajah.",
    busy: "Mencocokkan wajah",
    switchLabel: "Pakai wajah",
  },
  password: {
    description: "Konfirmasi dengan password.",
    busy: "Menyimpan",
    switchLabel: "Pakai password",
  },
};

async function uploadSignaturePhoto(file: File): Promise<string> {
  const body = new FormData();
  body.set("foto", new File([file], "wajah.webp", { type: file.type || "image/webp" }));
  body.set("jenis", "tanda_tangan");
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

async function grantedPosition(): Promise<{ lat: number; lng: number } | null> {
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    if (status.state !== "granted") return null;
    return await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({ lat: position.coords.latitude, lng: position.coords.longitude });
        },
        () => {
          resolve(null);
        },
        { timeout: 4000, maximumAge: 60_000 },
      );
    });
  } catch {
    return null;
  }
}

const COPY: Record<ApprovalDecision, { trigger: string; title: string; submit: string }> = {
  disetujui: { trigger: "Setujui", title: "Setujui pengajuan", submit: "Setujui" },
  ditolak: { trigger: "Tolak", title: "Tolak pengajuan", submit: "Tolak" },
};

export function ApprovalDialog({
  decision,
  docType,
  docId,
  fingerprint,
  face = false,
  summary,
  pending,
  serverError,
  fieldErrors,
  onSign,
  open,
  onOpenChange,
  labels,
  withNote = true,
}: {
  decision: ApprovalDecision;
  docType: ApprovalDocType;
  docId: string;
  fingerprint: boolean;
  face?: boolean;
  summary: ReactNode;
  pending: boolean;
  serverError?: string;
  fieldErrors?: { password?: string; note?: string };
  onSign: (signed: SignedDecision) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels?: { trigger: string; title: string; submit: string };
  withNote?: boolean;
}) {
  const id = useId();
  const copy = labels ?? COPY[decision];
  const [password, setPassword] = useState("");
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  const [deviceError, setDeviceError] = useState<string>();
  const initialMode: Mode = fingerprint ? "sidik" : face ? "wajah" : "password";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [camera, setCamera] = useState(false);
  const backup = mode === "password";
  const options = useAction(signatureOptionsAction);
  const busy = pending || working;
  const noteError = fieldErrors?.note;

  async function sign() {
    setDeviceError(undefined);
    setWorking(true);
    try {
      const position = await grantedPosition();
      const base = { note: note.trim() || undefined, ...(position ?? {}) };
      if (backup) {
        onSign({ method: "cadangan", password, ...base });
        return;
      }
      if (mode === "wajah") {
        setCamera(true);
        return;
      }
      if (!browserSupportsWebAuthn()) {
        setDeviceError("Perangkat ini belum mendukung sidik jari. Pakai password.");
        return;
      }
      const prepared = await options.executeAsync({ docType, docId, decision });
      if (!prepared.data) {
        setDeviceError(prepared.serverError ?? "Perangkat belum siap. Ulangi sekali lagi.");
        return;
      }
      const response = await startAuthentication({ optionsJSON: prepared.data.options });
      onSign({ method: "biometrik", response, ...base });
    } catch (caught) {
      setDeviceError(
        caught instanceof Error && caught.name === "NotAllowedError"
          ? "Sidik jari dibatalkan."
          : "Sidik jari belum terbaca. Ulangi sekali lagi.",
      );
    } finally {
      setWorking(false);
    }
  }

  const onCaptured = useCallback(
    (shot: CapturedFace) => {
      setCamera(false);
      setDeviceError(undefined);
      setWorking(true);
      void (async () => {
        try {
          const [photoPath, position] = await Promise.all([
            uploadSignaturePhoto(shot.file),
            grantedPosition(),
          ]);
          onSign({
            method: "wajah",
            photoPath,
            note: note.trim() || undefined,
            ...(position ?? {}),
          });
        } catch (caught) {
          setDeviceError(caught instanceof Error ? caught.message : "Foto wajah gagal diunggah.");
        } finally {
          setWorking(false);
        }
      })();
    },
    [note, onSign],
  );
  const closeCamera = useCallback(() => {
    setCamera(false);
  }, []);

  if (!fingerprint && !face) {
    return (
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        icon={FingerPrintIcon}
        tone="primary"
        title="Daftarkan sidik jari atau wajah dulu"
        description="Persetujuan wajib memakai sidik jari atau wajah yang terdaftar."
        trigger={
          <Button
            type="button"
            variant={decision === "disetujui" ? "default" : "danger-outline"}
            size="lg"
            className="min-h-11 flex-1"
          >
            <Icon icon={decision === "disetujui" ? Tick02Icon : Cancel01Icon} />
            {copy.trigger}
          </Button>
        }
      >
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            Daftarkan sekali di Akun saya, lalu dipakai untuk setiap persetujuan.
          </p>
          <div className="sticky bottom-0 -mx-5 mt-1 grid grid-cols-2 gap-2.5 border-t border-border bg-popover px-5 py-3.5 sm:-mx-6 sm:flex sm:justify-end sm:px-6 sm:py-4">
            <Button
              type="button"
              variant="outline"
              className="sm:min-w-28"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Batal
            </Button>
            <Button asChild variant="default" className="sm:min-w-28">
              <Link href="/portal/akun">
                <Icon icon={FingerPrintIcon} />
                Daftar sekarang
              </Link>
            </Button>
          </div>
        </div>
      </FormDialog>
    );
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setPassword("");
          setDeviceError(undefined);
          setMode(initialMode);
          setCamera(false);
        }
        onOpenChange(next);
      }}
      busy={busy}
      icon={decision === "disetujui" ? SecurityCheckIcon : SecurityBlockIcon}
      tone={decision === "disetujui" ? "primary" : "danger"}
      title={copy.title}
      description={MODE_COPY[mode].description}
      trigger={
        <Button
          type="button"
          variant={decision === "disetujui" ? "default" : "danger-outline"}
          size="lg"
          className="min-h-11 flex-1"
        >
          {decision === "disetujui" ? (
            <Icon icon={Tick02Icon} aria-hidden="true" />
          ) : (
            <Icon icon={Cancel01Icon} aria-hidden="true" />
          )}
          {copy.trigger}
        </Button>
      }
    >
      {camera ? (
        <FaceCapture title="Tanda tangan wajah" onCaptured={onCaptured} onClose={closeCamera} />
      ) : null}
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void sign();
        }}
      >
        <div className="grid gap-1 rounded-2xl bg-surface p-4 text-sm">{summary}</div>
        {withNote ? (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-catatan`}>
              {decision === "ditolak" ? "Alasan penolakan" : "Catatan (opsional)"}
            </Label>
            <Textarea
              id={`${id}-catatan`}
              rows={2}
              maxLength={500}
              value={note}
              aria-invalid={noteError ? true : undefined}
              aria-describedby={noteError ? `${id}-catatan-error` : undefined}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
            {noteError ? (
              <p id={`${id}-catatan-error`} className="text-sm text-destructive">
                {noteError}
              </p>
            ) : null}
          </div>
        ) : null}
        {backup ? (
          <PasswordField
            label="Password akun Anda"
            autoComplete="current-password"
            value={password}
            error={fieldErrors?.password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        ) : null}
        <div className="flex flex-wrap gap-1">
          {(["sidik", "wajah", "password"] as const)
            .filter(
              (item) =>
                item !== mode && (item === "password" || (item === "sidik" ? fingerprint : face)),
            )
            .map((item) => (
              <button
                key={item}
                type="button"
                disabled={busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-semibold text-primary hover:bg-primary-50 disabled:opacity-50"
                onClick={() => {
                  setDeviceError(undefined);
                  setMode(item);
                }}
              >
                <Icon
                  icon={
                    item === "sidik" ? FingerPrintIcon : item === "wajah" ? FaceIdIcon : Key01Icon
                  }
                  aria-hidden="true"
                  className="size-4"
                />
                {MODE_COPY[item].switchLabel}
              </button>
            ))}
        </div>
        {(deviceError ?? serverError) ? (
          <p role="alert" className="text-sm text-destructive">
            {deviceError ?? serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={busy}
          tone={decision === "disetujui" ? "primary" : "danger"}
          saveLabel={copy.submit}
          busyLabel={MODE_COPY[mode].busy}
          saveIcon={
            <Icon
              icon={
                mode === "password" ? Key01Icon : mode === "wajah" ? FaceIdIcon : FingerPrintIcon
              }
              aria-hidden="true"
            />
          }
          disabled={backup && !password}
          onCancel={() => {
            onOpenChange(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
