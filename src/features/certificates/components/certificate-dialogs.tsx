"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Delete02Icon, PencilEdit01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CERTIFICATE_MAX_PER_POSITION } from "@/config/certificates";
import {
  removeCertificateTypeAction,
  saveCertificateTypeAction,
  setPositionCertificatesAction,
} from "../actions";
import { certificateTypeSchema, positionCertificatesSchema } from "../schemas";
import type { CertificatePosition, CertificateType } from "../types";
import { parseMonths } from "../utils";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

export function CertificateTypeDialog({ type }: { type?: CertificateType }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [months, setMonths] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(
    type ? "Jenis sertifikat diperbarui." : "Jenis sertifikat ditambahkan.",
    () => {
      setOpen(false);
    },
  );
  const { execute, isExecuting, result, reset } = useAction(saveCertificateTypeAction, {
    onSuccess: done,
  });
  const label = type ? `Ubah sertifikat ${type.name}` : "Tambah jenis sertifikat";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(type?.name ?? "");
          setIssuer(type?.issuer ?? "");
          setMonths(type?.validMonths ? String(type.validMonths) : "");
          setDescription(type?.description ?? "");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={type ? "Ubah jenis sertifikat" : "Jenis sertifikat"}
      description="Masa berlaku dipakai untuk pengingat perpanjangan."
      icon={type ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        type ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Tambah sertifikat
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={label}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            id: type?.id ?? null,
            name,
            issuer,
            validMonths: parseMonths(months),
            description,
          };
          const check = certificateTypeSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <TextField
          label="Nama sertifikat"
          value={name}
          maxLength={80}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <TextField
          label="Penerbit"
          value={issuer}
          maxLength={80}
          hint="Boleh dikosongkan."
          error={errors.issuer}
          onChange={(event) => {
            setIssuer(event.target.value);
          }}
        />
        <TextField
          label="Masa berlaku (bulan)"
          inputMode="numeric"
          value={months}
          hint="Kosongkan kalau berlaku selamanya."
          error={errors.validMonths}
          onChange={(event) => {
            setMonths(event.target.value.replace(/\D/g, "").slice(0, 3));
          }}
        />
        <NoteField
          id={`sertifikat-keterangan-${type?.id ?? "baru"}`}
          label="Keterangan"
          value={description}
          error={errors.description}
          onChange={setDescription}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function RemoveCertificateTypeDialog({ type }: { type: CertificateType }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Jenis sertifikat dihapus.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(removeCertificateTypeAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      tone="danger"
      title={`Hapus ${type.name}?`}
      description="Sertifikat ini tidak lagi wajib di jabatan mana pun. Dokumen yang sudah diunggah tetap tersimpan."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: type.id });
      }}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}

export function PositionCertificatesDialog({
  position,
  types,
}: {
  position: CertificatePosition;
  types: readonly CertificateType[];
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [problem, setProblem] = useState<string>();
  const done = useDone("Sertifikat wajib disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(setPositionCertificatesAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setChosen(position.typeIds);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={`Sertifikat wajib ${position.title}`}
      description="Pemegang jabatan ini ditandai kalau sertifikatnya belum ada atau habis."
      icon={PencilEdit01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={PencilEdit01Icon} size={16} />
          Atur
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Atur sertifikat wajib ${position.title}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { positionId: position.id, typeIds: chosen };
          const check = positionCertificatesSchema.safeParse(input);
          if (!check.success) {
            setProblem(check.error.issues[0]?.message);
            return;
          }
          setProblem(undefined);
          execute(check.data);
        }}
      >
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Jenis sertifikat</legend>
          {types.map((type) => {
            const id = `wajib-${position.id}-${type.id}`;
            const checked = chosen.includes(type.id);
            return (
              <label
                key={type.id}
                htmlFor={id}
                className="flex min-h-11 items-center gap-3 rounded-lg border border-(--line-strong) px-3 py-2 text-[0.8125rem]"
              >
                <Checkbox
                  id={id}
                  checked={checked}
                  onCheckedChange={(value) => {
                    setChosen((current) =>
                      value === true
                        ? [...current, type.id]
                        : current.filter((item) => item !== type.id),
                    );
                  }}
                />
                {type.name}
              </label>
            );
          })}
        </fieldset>
        {chosen.length > CERTIFICATE_MAX_PER_POSITION ? (
          <p className="text-xs text-destructive">
            Paling banyak {CERTIFICATE_MAX_PER_POSITION} sertifikat wajib per jabatan.
          </p>
        ) : null}
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
