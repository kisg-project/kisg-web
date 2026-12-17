"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Download04Icon, IdentityCardIcon, RefreshIcon, NfcIcon } from "@hugeicons/core-free-icons";
import { Avatar } from "@/components/shared/avatar";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { formatDateWIB } from "@/lib/format";
import { reissueCardAction, saveRfidAction } from "../actions";
import { rfidSchema } from "../schemas";
import type { EmployeeCard } from "../queries";

function RfidDialog({ userId, current }: { userId: string; current: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current ?? "");
  const [error, setError] = useState<string | undefined>();
  const { execute, isExecuting, result, reset } = useAction(saveRfidAction, {
    onSuccess() {
      setOpen(false);
      toast.success("UID RFID disimpan.");
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setValue(current ?? "");
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="UID RFID kartu"
      description="Kosongkan kalau kartu belum memakai RFID."
      icon={NfcIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={NfcIcon} size={16} />
          UID RFID
        </Button>
      }
    >
      <form
        noValidate
        aria-label="UID RFID kartu"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = rfidSchema.safeParse({ userId, rfidUid: value });
          if (!check.success) {
            setError(check.error.issues[0]?.message);
            return;
          }
          setError(undefined);
          execute({ userId, rfidUid: value });
        }}
      >
        <TextField
          label="UID RFID"
          placeholder="Contoh: 04A1B2C3"
          autoCapitalize="characters"
          value={value}
          error={error}
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan"
        />
      </form>
    </FormDialog>
  );
}

function ReissueButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(reissueCardAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Kartu pegawai diterbitkan ulang.");
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Terbitkan ulang kartu ${name}?`}
      description="QR di kartu lama tidak berlaku lagi. Cetak kartu baru setelah ini."
      confirmLabel="Ya, terbitkan ulang"
      busyLabel="Menerbitkan"
      icon={RefreshIcon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ userId });
      }}
      trigger={
        <Button type="button" size="sm" variant="danger-outline">
          <Icon icon={RefreshIcon} size={16} />
          Terbitkan ulang
        </Button>
      }
    />
  );
}

export function EmployeeCardPanel({
  userId,
  fullName,
  nip,
  card,
  canManage,
}: {
  userId: string;
  fullName: string;
  nip: string;
  card: EmployeeCard;
  canManage: boolean;
}) {
  const [downloading, setDownloading] = useState(false);
  return (
    <section
      aria-labelledby="karyawan-kartu"
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="karyawan-kartu" className="text-sm font-semibold">
          Kartu pegawai
        </h2>
        <div className="flex flex-wrap gap-2">
          {canManage ? <RfidDialog userId={userId} current={card.rfidUid} /> : null}
          {canManage ? <ReissueButton userId={userId} name={fullName} /> : null}
          <Button
            type="button"
            size="sm"
            disabled={downloading}
            onClick={() => {
              setDownloading(true);
              void import("../card-pdf")
                .then(({ downloadEmployeeCard }) =>
                  downloadEmployeeCard({ fullName, nip, ...card }),
                )
                .then(() => {
                  toast.success("Kartu pegawai diunduh.");
                })
                .catch(() => {
                  toast.error("Kartu gagal dibuat. Coba lagi.");
                })
                .finally(() => {
                  setDownloading(false);
                });
            }}
          >
            <Icon icon={Download04Icon} size={16} />
            {downloading ? "Membuat kartu" : "Unduh kartu PDF"}
          </Button>
        </div>
      </div>
      <figure
        aria-label={`Kartu pegawai ${fullName}`}
        className="mx-auto grid w-full max-w-sm overflow-hidden rounded-2xl border border-(--line-strong) bg-white text-neutral-900 shadow-sm"
      >
        <div className="flex items-center justify-between bg-primary-700 px-4 py-2 text-white">
          <span className="flex items-center gap-2 text-xs font-semibold">
            <Icon icon={IdentityCardIcon} size={16} />
            Kartu pegawai
          </span>
          <span className="text-[0.625rem]">{siteConfig.name}</span>
        </div>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3">
          <Avatar src={card.avatarUrl} name={fullName} className="size-16 rounded-lg" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{fullName}</p>
            {card.position ? (
              <p className="truncate text-[0.6875rem] text-neutral-600">{card.position.title}</p>
            ) : null}
            {card.position?.department ? (
              <p className="truncate text-[0.6875rem] text-neutral-600">
                {card.position.department}
              </p>
            ) : null}
            <p className="mt-1 text-xs font-semibold text-primary-700 tabular-nums">{nip}</p>
          </div>
          <span
            role="img"
            aria-label={`QR verifikasi kartu ${fullName}`}
            className="block size-16 text-neutral-900 [&>svg]:size-full"
            dangerouslySetInnerHTML={{ __html: card.qrSvg }}
          />
        </div>
        <div className="bg-accent-400 h-1.5" />
      </figure>
      <p className="text-xs text-muted-foreground">
        Diterbitkan {formatDateWIB(card.issuedAt)}
        {card.rfidUid ? `, UID RFID ${card.rfidUid}` : ""}.{" "}
        <a
          href={card.verifyUrl}
          target="_blank"
          rel="noopener"
          className="font-medium text-primary underline-offset-2 hover:underline"
        >
          Buka halaman verifikasi
        </a>
      </p>
    </section>
  );
}
