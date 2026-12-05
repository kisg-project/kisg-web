"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Copy01Icon,
  File01Icon,
  Mail01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  PowerSocket01Icon,
  Settings02Icon,
  Upload04Icon,
  UserAdd01Icon,
  UserBlock01Icon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  inviteAgentAction,
  saveAgentAction,
  saveAgentSettingsAction,
  setAgentActiveAction,
} from "../actions";
import type { AgentRecord, AgentSettings } from "../queries";
import {
  AGENT_KIND_LABEL,
  AGENT_KINDS,
  AGREEMENT_MAX_BYTES,
  agentSchema,
  agentSettingsSchema,
  type AgentInput,
  type AgentValues,
  type AgentSettingsInput,
} from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function Fieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-1 text-xs font-semibold text-muted-foreground">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function PortalSwitch({ settings }: { settings: AgentSettings }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const turningOn = !settings.enabled;
  const { execute, isExecuting, result, reset } = useAction(saveAgentSettingsAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(data.enabled ? "Portal agen aktif." : "Portal agen dinonaktifkan.");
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
      icon={PowerSocket01Icon}
      tone={turningOn ? "primary" : "danger"}
      title={turningOn ? "Aktifkan portal agen?" : "Nonaktifkan portal agen?"}
      description={
        turningOn
          ? "Agen yang sudah diundang bisa masuk ke portal agen."
          : "Semua agen tidak bisa masuk sampai portal diaktifkan lagi."
      }
      confirmLabel={turningOn ? "Ya, aktifkan" : "Ya, nonaktifkan"}
      busyLabel="Menyimpan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ enabled: turningOn, claimDays: settings.claimDays });
      }}
      trigger={
        <Button type="button" size="sm" variant={turningOn ? "default" : "danger-outline"}>
          <Icon icon={PowerSocket01Icon} size={18} />
          {turningOn ? "Aktifkan portal agen" : "Nonaktifkan portal"}
        </Button>
      }
    />
  );
}

export function ClaimSettingsDialog({ settings }: { settings: AgentSettings }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const values = (): AgentSettingsInput => ({
    enabled: settings.enabled,
    claimDays: settings.claimDays,
  });
  const form = useForm<AgentSettingsInput>({
    resolver: zodResolver(agentSettingsSchema),
    defaultValues: values(),
  });
  const { execute, isExecuting, result, reset } = useAction(saveAgentSettingsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Masa klaim tersimpan.");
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
      title="Masa klaim konsumen"
      description="Calon pembeli yang didaftarkan agen terlindungi selama masa ini."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={18} />
          Masa klaim
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Masa klaim konsumen"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((input) => {
            execute(input);
          })(event);
        }}
      >
        <TextField
          label="Masa klaim (hari)"
          inputMode="numeric"
          error={form.formState.errors.claimDays?.message}
          {...form.register("claimDays")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan masa klaim" />
      </form>
    </FormDialog>
  );
}

function toInput(agent?: AgentRecord): AgentInput {
  return {
    id: agent?.id,
    kind: agent?.kind ?? "perorangan",
    name: agent?.name ?? "",
    officeName: agent?.officeName ?? "",
    phone: agent?.phone ?? "",
    email: agent?.email ?? "",
    address: agent?.address ?? "",
    agreementNumber: agent?.agreementNumber ?? "",
    agreementStart: agent?.agreementStart ?? "",
    agreementEnd: agent?.agreementEnd ?? "",
    note: agent?.note ?? "",
    nik: agent?.finance.nik ?? "",
    npwp: agent?.finance.npwp ?? "",
    bankName: agent?.finance.bankName ?? "",
    accountNumber: agent?.finance.accountNumber ?? "",
    accountName: agent?.finance.accountName ?? "",
  };
}

export function AgentDialog({ agent }: { agent?: AgentRecord }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<AgentInput, unknown, AgentValues>({
    resolver: zodResolver(agentSchema),
    defaultValues: toInput(agent),
  });
  const kind = useWatch({ control: form.control, name: "kind" });
  const { execute, isExecuting, result, reset } = useAction(saveAgentAction, {
    onSuccess() {
      setOpen(false);
      toast.success(agent ? "Data agen diperbarui." : "Agen terdaftar.");
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  const title = agent ? `Ubah agen ${agent.name}` : "Daftarkan agen";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(toInput(agent));
        setOpen(next);
      }}
      title={title}
      icon={agent ? PencilEdit01Icon : UserAdd01Icon}
      busy={isExecuting}
      trigger={
        agent ? (
          <Button type="button" size="sm" variant="ghost" aria-label={title}>
            <Icon icon={PencilEdit01Icon} size={16} />
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={18} />
            Daftarkan agen
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Data agen"
        className="grid gap-5"
        onSubmit={(event) => {
          void form.handleSubmit((input) => {
            execute(input);
          })(event);
        }}
      >
        <Fieldset legend="Data agen">
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="kind"
              render={({ field, fieldState }) => (
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor="agen-jenis">Jenis</Label>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="agen-jenis"
                      className="h-11 w-full rounded-md px-3"
                      aria-invalid={fieldState.error ? true : undefined}
                    >
                      <SelectValue placeholder="Pilih" />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {AGENT_KINDS.map((item) => (
                        <SelectItem key={item} value={item} className="min-h-10">
                          {AGENT_KIND_LABEL[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            <TextField
              label={kind === "kantor" ? "Nama PIC" : "Nama lengkap"}
              error={errors.name?.message}
              {...form.register("name")}
            />
          </div>
          {kind === "kantor" ? (
            <TextField
              label="Nama kantor agen"
              error={errors.officeName?.message}
              {...form.register("officeName")}
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nomor HP"
              inputMode="tel"
              autoComplete="off"
              error={errors.phone?.message}
              {...form.register("phone")}
            />
            <TextField
              label="Email"
              type="email"
              inputMode="email"
              autoComplete="off"
              error={errors.email?.message}
              {...form.register("email")}
            />
          </div>
          <TextField
            label="Alamat (opsional)"
            error={errors.address?.message}
            {...form.register("address")}
          />
        </Fieldset>
        <Fieldset legend="Perjanjian kerja sama">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Nomor perjanjian (opsional)"
              error={errors.agreementNumber?.message}
              {...form.register("agreementNumber")}
            />
            <TextField
              label="Mulai berlaku"
              type="date"
              error={errors.agreementStart?.message}
              {...form.register("agreementStart")}
            />
            <TextField
              label="Berakhir"
              type="date"
              error={errors.agreementEnd?.message}
              {...form.register("agreementEnd")}
            />
          </div>
        </Fieldset>
        <Fieldset legend="Rekening dan pajak komisi">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="NIK (opsional)"
              inputMode="numeric"
              error={errors.nik?.message}
              {...form.register("nik")}
            />
            <TextField
              label="NPWP (opsional)"
              inputMode="numeric"
              error={errors.npwp?.message}
              {...form.register("npwp")}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Bank (opsional)"
              error={errors.bankName?.message}
              {...form.register("bankName")}
            />
            <TextField
              label="Nomor rekening (opsional)"
              inputMode="numeric"
              error={errors.accountNumber?.message}
              {...form.register("accountNumber")}
            />
            <TextField
              label="Atas nama (opsional)"
              error={errors.accountName?.message}
              {...form.register("accountName")}
            />
          </div>
        </Fieldset>
        <div className="grid gap-1.5">
          <Label htmlFor="agen-catatan">Catatan (opsional)</Label>
          <Textarea id="agen-catatan" rows={2} maxLength={500} {...form.register("note")} />
          {errors.note?.message ? (
            <p className="text-sm text-destructive">{errors.note.message}</p>
          ) : null}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Simpan agen" />
      </form>
    </FormDialog>
  );
}

export function InviteAgentButton({ agent }: { agent: AgentRecord }) {
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  const resend = agent.account === "menunggu_aktivasi";
  const { execute, isExecuting } = useAction(inviteAgentAction, {
    onSuccess({ data }) {
      if (data.emailed) toast.success(`Undangan terkirim ke ${data.email}.`);
      else setLink(data.link);
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Undangan gagal dikirim.");
    },
  });
  const label = resend ? `Kirim ulang undangan ${agent.name}` : `Undang akun ${agent.name}`;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={resend ? "outline" : "default"}
        aria-label={label}
        disabled={isExecuting}
        aria-busy={isExecuting}
        onClick={() => {
          execute({ agentId: agent.id });
        }}
      >
        <Icon icon={Mail01Icon} size={16} />
        {isExecuting ? "Mengirim" : resend ? "Kirim ulang" : "Undang akun"}
      </Button>
      <FormDialog
        open={link !== null}
        onOpenChange={(next) => {
          if (!next) setLink(null);
        }}
        title="Tautan aktivasi agen"
        description="Email belum terkirim. Kirim tautan ini ke agen lewat WhatsApp."
        icon={Mail01Icon}
      >
        <div className="grid gap-4">
          <p className="rounded-lg border border-(--line-strong) bg-muted px-3 py-2 text-xs break-all">
            {link}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLink(null);
              }}
            >
              Tutup
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!link) return;
                void navigator.clipboard.writeText(link).then(() => {
                  toast.success("Tautan disalin.");
                });
              }}
            >
              <Icon icon={Copy01Icon} size={16} />
              Salin tautan
            </Button>
          </div>
        </div>
      </FormDialog>
    </>
  );
}

export function AgentActiveButton({ agent }: { agent: AgentRecord }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const deactivate = agent.isActive;
  const { execute, isExecuting, result, reset } = useAction(setAgentActiveAction, {
    onSuccess({ data }) {
      setOpen(false);
      toast.success(data.active ? `${agent.name} aktif lagi.` : `${agent.name} dinonaktifkan.`);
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
      icon={deactivate ? UserBlock01Icon : UserCheck01Icon}
      tone={deactivate ? "danger" : "primary"}
      title={deactivate ? `Nonaktifkan ${agent.name}?` : `Aktifkan ${agent.name}?`}
      description={
        deactivate
          ? "Agen langsung keluar dan tidak bisa masuk ke portal agen."
          : "Agen bisa masuk lagi ke portal agen."
      }
      confirmLabel={deactivate ? "Ya, nonaktifkan" : "Ya, aktifkan"}
      busyLabel="Menyimpan"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ agentId: agent.id, active: !deactivate });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          variant={deactivate ? "danger-outline" : "outline"}
          aria-label={deactivate ? `Nonaktifkan ${agent.name}` : `Aktifkan ${agent.name}`}
        >
          <Icon icon={deactivate ? UserBlock01Icon : UserCheck01Icon} size={16} />
          {deactivate ? "Nonaktifkan" : "Aktifkan"}
        </Button>
      }
    />
  );
}

const AGREEMENT_URL = "agen/perjanjian";

export function AgreementUpload({ agent }: { agent: AgentRecord }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (file.type !== "application/pdf") {
      toast.error("Pilih file PDF.");
      return;
    }
    if (file.size > AGREEMENT_MAX_BYTES) {
      toast.error("Ukuran PDF maksimal 5 MB.");
      return;
    }
    setBusy(true);
    const body = new FormData();
    body.set("agen", agent.id);
    body.set("file", file);
    try {
      const response = await fetch(AGREEMENT_URL, { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok) {
        toast.error(json?.message ?? "Perjanjian gagal diunggah.");
        return;
      }
      toast.success("Perjanjian tersimpan.");
      router.refresh();
    } catch {
      toast.error("Perjanjian gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label={`File perjanjian ${agent.name}`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        aria-busy={busy}
        aria-label={`${agent.hasAgreement ? "Ganti PDF" : "Unggah PDF"} perjanjian ${agent.name}`}
        onClick={() => input.current?.click()}
      >
        <Icon icon={Upload04Icon} size={16} />
        {busy ? "Mengunggah" : agent.hasAgreement ? "Ganti PDF" : "Unggah PDF"}
      </Button>
      {agent.hasAgreement ? (
        <Button asChild size="sm" variant="ghost">
          <a
            href={`${AGREEMENT_URL}?agen=${agent.id}`}
            target="_blank"
            rel="noopener"
            aria-label={`Lihat perjanjian ${agent.name}`}
          >
            <Icon icon={File01Icon} size={16} />
            Perjanjian
          </a>
        </Button>
      ) : null}
    </>
  );
}
