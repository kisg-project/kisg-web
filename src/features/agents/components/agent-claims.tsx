"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Cancel01Icon,
  CalendarAdd01Icon,
  PlusSignIcon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cancelClaimAction, extendClaimAction, registerClaimAction } from "../actions";
import {
  cancelClaimSchema,
  extendClaimSchema,
  registerClaimSchema,
  type CancelClaimInput,
  type ExtendClaimInput,
  type RegisterClaimInput,
  type RegisterClaimValues,
} from "../schemas";

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

const NO_PROJECT = "tanpa-proyek";

export function RegisterClaimDialog({
  projects,
  claimDays,
  trigger,
}: {
  projects: readonly { id: string; name: string }[];
  claimDays: number;
  trigger?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): RegisterClaimInput => ({
    fullName: "",
    phone: "",
    projectId: projects[0]?.id ?? null,
    note: "",
    consent: false,
  });
  const form = useForm<RegisterClaimInput, unknown, RegisterClaimValues>({
    resolver: zodResolver(registerClaimSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(registerClaimAction, {
    onSuccess() {
      setOpen(false);
      toast.success(`Konsumen terdaftar. Terlindungi ${String(claimDays)} hari.`);
      router.refresh();
    },
  });
  const close = () => {
    setOpen(false);
    reset();
  };
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(blank());
          reset();
        }
        setOpen(next);
      }}
      title="Daftarkan konsumen"
      description={`Nomor yang belum ada di KIS Group terlindungi ${String(claimDays)} hari untuk Anda.`}
      icon={UserAdd01Icon}
      busy={isExecuting}
      trigger={
        trigger ?? (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={18} />
            Daftarkan konsumen
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Data konsumen"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama konsumen"
            autoComplete="off"
            error={errors.fullName?.message}
            {...form.register("fullName")}
          />
          <TextField
            label="Nomor HP konsumen"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="0812 3456 7890"
            error={errors.phone?.message}
            {...form.register("phone")}
          />
        </div>
        <Controller
          control={form.control}
          name="projectId"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="klaim-proyek">Proyek yang diminati</Label>
              <Select
                value={field.value ?? NO_PROJECT}
                onValueChange={(value) => {
                  field.onChange(value === NO_PROJECT ? null : value);
                }}
              >
                <SelectTrigger id="klaim-proyek" className="h-11 w-full rounded-md px-3">
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {projects.map((item) => (
                    <SelectItem key={item.id} value={item.id} className="min-h-10">
                      {item.name}
                    </SelectItem>
                  ))}
                  <SelectItem value={NO_PROJECT} className="min-h-10">
                    Belum menentukan
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="klaim-catatan">Catatan untuk marketing (opsional)</Label>
          <Textarea
            id="klaim-catatan"
            rows={2}
            maxLength={500}
            placeholder="Contoh: minat tipe 36, rencana KPR, bisa dihubungi sore."
            {...form.register("note")}
          />
          <FieldError message={errors.note?.message} />
        </div>
        <Controller
          control={form.control}
          name="consent"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="klaim-setuju"
                  checked={field.value}
                  onCheckedChange={(value) => {
                    field.onChange(value === true);
                  }}
                  aria-invalid={errors.consent ? true : undefined}
                  className="mt-0.5"
                />
                <Label htmlFor="klaim-setuju" className="text-xs leading-relaxed font-normal">
                  Konsumen sudah setuju nama dan nomor HP-nya dikirim ke KIS Group untuk dihubungi
                  marketing.
                </Label>
              </div>
              <FieldError message={errors.consent?.message} />
            </div>
          )}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={close}
          saveLabel="Daftarkan"
          busyLabel="Mendaftarkan"
        />
      </form>
    </FormDialog>
  );
}

export function ExtendClaimDialog({ claimId, label }: { claimId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<ExtendClaimInput>({
    resolver: zodResolver(extendClaimSchema),
    defaultValues: { claimId, days: 14 },
  });
  const { execute, isExecuting, result, reset } = useAction(extendClaimAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Klaim diperpanjang.");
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
        if (next) form.reset({ claimId, days: 14 });
        setOpen(next);
      }}
      title={`Perpanjang klaim ${label}`}
      icon={CalendarAdd01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={`Perpanjang klaim ${label}`}>
          <Icon icon={CalendarAdd01Icon} size={16} />
          Perpanjang
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Perpanjang klaim"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <TextField
          label="Tambah masa klaim (hari)"
          inputMode="numeric"
          error={form.formState.errors.days?.message}
          {...form.register("days")}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter busy={isExecuting} onCancel={close} saveLabel="Perpanjang klaim" />
      </form>
    </FormDialog>
  );
}

export function CancelClaimDialog({ claimId, label }: { claimId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useForm<CancelClaimInput>({
    resolver: zodResolver(cancelClaimSchema),
    defaultValues: { claimId, reason: "" },
  });
  const { execute, isExecuting, result, reset } = useAction(cancelClaimAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Klaim dibatalkan.");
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
        if (next) form.reset({ claimId, reason: "" });
        setOpen(next);
      }}
      title={`Batalkan klaim ${label}?`}
      description="Agen kehilangan hak komisi atas konsumen ini."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button
          type="button"
          size="sm"
          variant="danger-outline"
          aria-label={`Batalkan klaim ${label}`}
        >
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Batalkan klaim"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`batal-${claimId}`}>Alasan</Label>
          <Textarea id={`batal-${claimId}`} rows={2} maxLength={300} {...form.register("reason")} />
          <FieldError message={form.formState.errors.reason?.message} />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={close}
          tone="danger"
          saveLabel="Batalkan klaim"
          busyLabel="Membatalkan"
        />
      </form>
    </FormDialog>
  );
}
