"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  CheckmarkBadge01Icon,
  Copy01Icon,
  GiftIcon,
  Link01Icon,
  MoneySend01Icon,
  PlusSignIcon,
  Settings02Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { compressImage } from "@/lib/image";
import {
  approveRewardAction,
  attachReferralCodeAction,
  createReferralCodeAction,
  payRewardAction,
  saveReferralSettingsAction,
  setCodeActiveAction,
} from "../actions";
import {
  attachCodeSchema,
  createCodeSchema,
  referralSettingsSchema,
  type AttachCodeInput,
  type CreateCodeInput,
  type ReferralSettingsInput,
  type ReferralSettingsValues,
} from "../schemas";

const MAX_PROOF = 5 * 1024 * 1024;

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

export function ReferralSettingsDialog({
  enabled,
  rewardAmount,
  terms,
}: {
  enabled: boolean;
  rewardAmount: number;
  terms: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): ReferralSettingsInput => ({ enabled, rewardAmount, terms: terms ?? "" });
  const form = useForm<ReferralSettingsInput, unknown, ReferralSettingsValues>({
    resolver: zodResolver(referralSettingsSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveReferralSettingsAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(data.enabled ? "Program referral aktif." : "Program referral dinonaktifkan.");
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(values());
        setOpen(next);
      }}
      title="Pengaturan referral"
      description="Hadiah untuk konsumen lama yang mereferensikan pembeli sampai akad."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant={enabled ? "outline" : "default"}>
          <Icon icon={Settings02Icon} size={18} />
          {enabled ? "Pengaturan" : "Aktifkan program"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Pengaturan referral"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((input) => {
            execute(input);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="enabled"
          render={({ field }) => (
            <div className="flex items-center gap-2.5">
              <Checkbox
                id="referral-aktif"
                checked={field.value}
                onCheckedChange={(value) => {
                  field.onChange(value === true);
                }}
              />
              <Label htmlFor="referral-aktif">Program referral aktif</Label>
            </div>
          )}
        />
        <TextField
          label="Hadiah per pembeli akad (Rp)"
          inputMode="numeric"
          error={form.formState.errors.rewardAmount?.message}
          {...form.register("rewardAmount")}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="referral-ketentuan">Ketentuan singkat (opsional)</Label>
          <Textarea id="referral-ketentuan" rows={3} maxLength={500} {...form.register("terms")} />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan pengaturan" />
      </form>
    </FormDialog>
  );
}

export function CreateCodeDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank: CreateCodeInput = { holderName: "", holderPhone: "" };
  const form = useForm<CreateCodeInput>({
    resolver: zodResolver(createCodeSchema),
    defaultValues: blank,
  });
  const { execute, isExecuting, result, reset } = useAction(createReferralCodeAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(`Kode ${data.code} siap dibagikan.`);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank);
        setOpen(next);
      }}
      title="Buat kode referral"
      description="Untuk konsumen lama. Satu nomor HP satu kode."
      icon={GiftIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={PlusSignIcon} size={18} />
          Buat kode
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Kode referral"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((input) => {
            execute(input);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama konsumen lama"
            error={form.formState.errors.holderName?.message}
            {...form.register("holderName")}
          />
          <TextField
            label="Nomor HP konsumen lama"
            type="tel"
            inputMode="tel"
            placeholder="0812 3456 7890"
            error={form.formState.errors.holderPhone?.message}
            {...form.register("holderPhone")}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Buat kode" />
      </form>
    </FormDialog>
  );
}

export function ShareCodeButton({
  link,
  text,
  code,
}: {
  link: string;
  text: string;
  code: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Salin tautan ${code}`}
        onClick={() => {
          void navigator.clipboard.writeText(link).then(() => {
            toast.success("Tautan disalin.");
          });
        }}
      >
        <Icon icon={Copy01Icon} size={16} />
        Salin tautan
      </Button>
      <Button asChild size="sm" variant="outline">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener"
          aria-label={`Kirim kode ${code} lewat WhatsApp`}
        >
          <Icon icon={Link01Icon} size={16} />
          WhatsApp
        </a>
      </Button>
    </div>
  );
}

export function CodeActiveButton({
  codeId,
  code,
  active,
}: {
  codeId: string;
  code: string;
  active: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(setCodeActiveAction, {
    onSuccess() {
      setOpen(false);
      toast.success(active ? `Kode ${code} dinonaktifkan.` : `Kode ${code} aktif lagi.`);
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
      tone={active ? "danger" : "primary"}
      title={active ? `Nonaktifkan kode ${code}?` : `Aktifkan kode ${code}?`}
      description={
        active
          ? "Lead baru tidak bisa memakai kode ini. Hadiah yang sudah berjalan tetap."
          : "Kode bisa dipakai lagi oleh calon pembeli."
      }
      confirmLabel={active ? "Ya, nonaktifkan" : "Ya, aktifkan"}
      busyLabel="Menyimpan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ codeId, active: !active });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          variant={active ? "danger-outline" : "outline"}
          aria-label={active ? `Nonaktifkan kode ${code}` : `Aktifkan kode ${code}`}
        >
          {active ? "Nonaktifkan" : "Aktifkan"}
        </Button>
      }
    />
  );
}

export function AttachCodeDialog({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank: AttachCodeInput = { leadId, code: "" };
  const form = useForm<AttachCodeInput>({
    resolver: zodResolver(attachCodeSchema),
    defaultValues: blank,
  });
  const { execute, isExecuting, result, reset } = useAction(attachReferralCodeAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Kode referral ditautkan.");
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank);
        setOpen(next);
      }}
      title="Tautkan kode referral"
      description="Untuk konsumen yang datang lewat referensi konsumen lama."
      icon={GiftIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={GiftIcon} size={16} />
          Kode referral
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Tautkan kode referral"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((input) => {
            execute(input);
          })(event);
        }}
      >
        <TextField
          label="Kode referral"
          autoCapitalize="characters"
          placeholder="KIS7Q2MA"
          error={form.formState.errors.code?.message}
          {...form.register("code")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Tautkan kode" />
      </form>
    </FormDialog>
  );
}

export function ApproveRewardButton({ rewardId, label }: { rewardId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(approveRewardAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Hadiah disetujui.");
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
      icon={CheckmarkBadge01Icon}
      title={`Setujui hadiah ${label}?`}
      description="Keuangan bisa mentransfer setelah disetujui."
      confirmLabel="Ya, setujui"
      busyLabel="Menyetujui"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ rewardId });
      }}
      trigger={
        <Button type="button" size="sm" aria-label={`Setujui hadiah ${label}`}>
          <Icon icon={CheckmarkBadge01Icon} size={16} />
          Setujui
        </Button>
      }
    />
  );
}

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

export function PayRewardDialog({
  rewardId,
  label,
  amount,
}: {
  rewardId: string;
  label: string;
  amount: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState("");
  const [transferRef, setTransferRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(payRewardAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pembayaran hadiah tercatat.");
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const title = `Catat transfer hadiah ${label}`;
  const submit = async () => {
    setProblem(undefined);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
      setProblem("Isi tanggal transfer.");
      return;
    }
    if (!file) {
      setProblem("Unggah bukti transfer dulu.");
      return;
    }
    setUploading(true);
    try {
      const ready =
        file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
      if (ready.size > MAX_PROOF) {
        setProblem("Ukuran bukti maksimal 5 MB.");
        return;
      }
      const body = new FormData();
      body.set("hadiah", rewardId);
      body.set("file", ready);
      const response = await fetch("referral/bukti", { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path) {
        setProblem(json?.message ?? "Bukti gagal diunggah. Coba lagi.");
        return;
      }
      execute({ rewardId, paidOn, transferRef, proofPath: json.path });
    } catch {
      setProblem("Bukti gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPaidOn(todayWib());
          setTransferRef("");
          setFile(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description={`Transfer ${amount} ke konsumen lama, lalu catat buktinya.`}
      icon={MoneySend01Icon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" aria-label={title}>
          <Icon icon={MoneySend01Icon} size={16} />
          Catat transfer
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Bukti transfer hadiah"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal transfer"
            type="date"
            value={paidOn}
            max={todayWib()}
            onChange={(event) => {
              setPaidOn(event.target.value);
            }}
          />
          <TextField
            label="Nomor referensi (opsional)"
            value={transferRef}
            maxLength={80}
            onChange={(event) => {
              setTransferRef(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            className="sr-only"
            tabIndex={-1}
            aria-label="File bukti transfer hadiah"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={() => input.current?.click()}
          >
            <Icon icon={Upload04Icon} size={16} />
            {file ? "Ganti bukti" : "Pilih bukti transfer"}
          </Button>
          {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan pembayaran"
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
        />
      </form>
    </FormDialog>
  );
}
