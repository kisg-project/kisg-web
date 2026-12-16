"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  UserAccountIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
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
import {
  EDUCATION_LEVEL_LABEL,
  EDUCATION_LEVELS,
  EMPLOYMENT_NEEDS_END,
  EMPLOYMENT_STATUS_LABEL,
  EMPLOYMENT_STATUSES,
  FAMILY_RELATION_LABEL,
  FAMILY_RELATIONS,
  GENDER_LABEL,
  GENDERS,
  MARITAL_STATUS_LABEL,
  MARITAL_STATUSES,
} from "@/config/hr";
import { formatPhoneDisplay } from "@/lib/format";
import {
  removeFamilyMemberAction,
  saveEmploymentAction,
  saveFamilyMemberAction,
  savePersonalAction,
  saveSensitiveAction,
} from "../actions";
import {
  employmentSchema,
  familyMemberSchema,
  personalSchema,
  sensitiveSchema,
  type EmploymentInput,
  type FamilyMemberInput,
  type PersonalInput,
  type SensitiveInput,
} from "../schemas";
import type { EmployeeFamilyMember, EmployeeFile } from "../queries";

const NONE = "tidak-ada";

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function ChoiceField<T extends FieldValues>({
  control,
  name,
  id,
  label,
  options,
  optional = false,
}: {
  control: Control<T>;
  name: Path<T>;
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  optional?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const current: unknown = field.value;
        const value =
          typeof current === "string" && current !== "" ? current : optional ? NONE : "";
        return (
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Select
              value={value}
              onValueChange={(next) => {
                field.onChange(next === NONE ? "" : next);
              }}
            >
              <SelectTrigger
                id={id}
                className="h-11 w-full rounded-md px-3"
                aria-invalid={fieldState.error ? true : undefined}
              >
                <SelectValue placeholder="Pilih" />
              </SelectTrigger>
              <SelectContent position="popper">
                {optional ? (
                  <SelectItem value={NONE} className="min-h-10">
                    Tidak diisi
                  </SelectItem>
                ) : null}
                {options.map((item) => (
                  <SelectItem key={item.value} value={item.value} className="min-h-10">
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError message={fieldState.error?.message} />
          </div>
        );
      }}
    />
  );
}

function useSave(message: string, onDone: () => void) {
  const router = useRouter();
  return () => {
    toast.success(message);
    onDone();
    router.refresh();
  };
}

function EditTrigger({ label, title }: { label: string; title: string }) {
  return (
    <Button type="button" size="sm" variant="outline" aria-label={title}>
      <Icon icon={PencilEdit01Icon} size={16} />
      {label}
    </Button>
  );
}

function ServerError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

export function EmploymentDialog({ file }: { file: EmployeeFile }) {
  const [open, setOpen] = useState(false);
  const values = (): EmploymentInput => ({
    userId: file.id,
    employmentStatus: file.employment?.status ?? "tetap",
    joinedOn: file.employment?.joinedOn ?? "",
    endsOn: file.employment?.endsOn ?? "",
    workLocationId: file.employment?.workLocationId ?? null,
    managerId: file.employment?.managerId ?? null,
  });
  const form = useForm<EmploymentInput>({
    resolver: zodResolver(employmentSchema, undefined, { raw: true }),
    defaultValues: values(),
  });
  const done = useSave("Profil kerja disimpan.", () => {
    setOpen(false);
  });
  const { execute, result, isExecuting, reset } = useAction(saveEmploymentAction, {
    onSuccess: done,
  });
  const status = useWatch({ control: form.control, name: "employmentStatus" });
  const errors = form.formState.errors;
  const title = `Ubah profil kerja ${file.fullName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(values());
        reset();
        setOpen(next);
      }}
      title={title}
      icon={UserAccountIcon}
      busy={isExecuting}
      trigger={<EditTrigger label="Ubah" title={title} />}
    >
      <form
        noValidate
        aria-label="Profil kerja"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ChoiceField
            control={form.control}
            name="employmentStatus"
            id="kerja-status"
            label="Status kerja"
            options={options(EMPLOYMENT_STATUSES, EMPLOYMENT_STATUS_LABEL)}
          />
          <TextField
            label="Tanggal masuk"
            type="date"
            error={errors.joinedOn?.message}
            {...form.register("joinedOn")}
          />
          {EMPLOYMENT_NEEDS_END.includes(status) ? (
            <TextField
              label="Tanggal berakhir"
              type="date"
              error={errors.endsOn?.message}
              {...form.register("endsOn")}
            />
          ) : null}
          <Controller
            control={form.control}
            name="workLocationId"
            render={({ field }) => (
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="kerja-lokasi">Lokasi kerja</Label>
                <Select
                  value={field.value ?? NONE}
                  onValueChange={(next) => {
                    field.onChange(next === NONE ? null : next);
                  }}
                >
                  <SelectTrigger id="kerja-lokasi" className="h-11 w-full rounded-md px-3">
                    <SelectValue placeholder="Pilih" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={NONE} className="min-h-10">
                      Belum ditentukan
                    </SelectItem>
                    {file.options.locations.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="min-h-10">
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          <Controller
            control={form.control}
            name="managerId"
            render={({ field, fieldState }) => (
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="kerja-atasan">Atasan langsung</Label>
                <Select
                  value={field.value ?? NONE}
                  onValueChange={(next) => {
                    field.onChange(next === NONE ? null : next);
                  }}
                >
                  <SelectTrigger
                    id="kerja-atasan"
                    className="h-11 w-full rounded-md px-3"
                    aria-invalid={fieldState.error ? true : undefined}
                  >
                    <SelectValue placeholder="Pilih" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={NONE} className="min-h-10">
                      Ikut struktur jabatan
                    </SelectItem>
                    {file.options.managers.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="min-h-10">
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={fieldState.error?.message} />
              </div>
            )}
          />
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan profil kerja"
        />
      </form>
    </FormDialog>
  );
}

export function PersonalDialog({ file }: { file: EmployeeFile }) {
  const [open, setOpen] = useState(false);
  const values = (): PersonalInput => {
    const data = file.personal;
    return {
      userId: file.id,
      birthPlace: data?.birthPlace ?? "",
      birthDate: data?.birthDate ?? "",
      gender: data?.gender ?? "",
      maritalStatus: data?.maritalStatus ?? "",
      address: data?.address ?? "",
      domicileAddress: data?.domicileAddress ?? "",
      emergencyName: data?.emergencyName ?? "",
      emergencyRelation: data?.emergencyRelation ?? "",
      emergencyPhone: data?.emergencyPhone ? formatPhoneDisplay(data.emergencyPhone) : "",
      educationLevel: data?.educationLevel ?? "",
      educationInstitution: data?.educationInstitution ?? "",
      educationMajor: data?.educationMajor ?? "",
      graduationYear: data?.graduationYear ?? "",
    };
  };
  const form = useForm<PersonalInput>({
    resolver: zodResolver(personalSchema, undefined, { raw: true }),
    defaultValues: values(),
  });
  const done = useSave("Data pribadi disimpan.", () => {
    setOpen(false);
  });
  const { execute, result, isExecuting, reset } = useAction(savePersonalAction, {
    onSuccess: done,
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(values());
        reset();
        setOpen(next);
      }}
      title="Ubah data pribadi"
      icon={UserAccountIcon}
      busy={isExecuting}
      trigger={<EditTrigger label="Ubah" title="Ubah data pribadi" />}
    >
      <form
        noValidate
        aria-label="Data pribadi"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tempat lahir"
            error={errors.birthPlace?.message}
            {...form.register("birthPlace")}
          />
          <TextField
            label="Tanggal lahir"
            type="date"
            error={errors.birthDate?.message}
            {...form.register("birthDate")}
          />
          <ChoiceField
            control={form.control}
            name="gender"
            id="pribadi-kelamin"
            label="Jenis kelamin"
            options={options(GENDERS, GENDER_LABEL)}
            optional
          />
          <ChoiceField
            control={form.control}
            name="maritalStatus"
            id="pribadi-kawin"
            label="Status perkawinan"
            options={options(MARITAL_STATUSES, MARITAL_STATUS_LABEL)}
            optional
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pribadi-alamat">Alamat sesuai KTP</Label>
          <Textarea id="pribadi-alamat" rows={2} {...form.register("address")} />
          <FieldError message={errors.address?.message} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pribadi-domisili">Alamat domisili</Label>
          <Textarea id="pribadi-domisili" rows={2} {...form.register("domicileAddress")} />
          <FieldError message={errors.domicileAddress?.message} />
        </div>
        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-1 text-sm font-medium">Kontak darurat</legend>
          <TextField
            label="Nama kontak darurat"
            error={errors.emergencyName?.message}
            {...form.register("emergencyName")}
          />
          <TextField
            label="Hubungan"
            placeholder="Contoh: Kakak"
            error={errors.emergencyRelation?.message}
            {...form.register("emergencyRelation")}
          />
          <TextField
            label="Nomor HP kontak darurat"
            inputMode="tel"
            error={errors.emergencyPhone?.message}
            {...form.register("emergencyPhone")}
          />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-medium">Pendidikan terakhir</legend>
          <ChoiceField
            control={form.control}
            name="educationLevel"
            id="pribadi-pendidikan"
            label="Jenjang"
            options={options(EDUCATION_LEVELS, EDUCATION_LEVEL_LABEL)}
            optional
          />
          <TextField
            label="Sekolah atau kampus"
            error={errors.educationInstitution?.message}
            {...form.register("educationInstitution")}
          />
          <TextField
            label="Jurusan"
            error={errors.educationMajor?.message}
            {...form.register("educationMajor")}
          />
          <TextField
            label="Tahun lulus"
            inputMode="numeric"
            error={errors.graduationYear?.message}
            {...form.register("graduationYear")}
          />
        </fieldset>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan data pribadi"
        />
      </form>
    </FormDialog>
  );
}

export function FamilyMemberDialog({
  userId,
  member,
}: {
  userId: string;
  member?: EmployeeFamilyMember;
}) {
  const [open, setOpen] = useState(false);
  const values = (): FamilyMemberInput => ({
    id: member?.id,
    userId,
    fullName: member?.fullName ?? "",
    relation: member?.relation ?? "anak",
    birthDate: member?.birthDate ?? "",
    isDependent: member?.isDependent ?? false,
  });
  const form = useForm<FamilyMemberInput>({
    resolver: zodResolver(familyMemberSchema, undefined, { raw: true }),
    defaultValues: values(),
  });
  const done = useSave(
    member ? "Data keluarga diperbarui." : "Anggota keluarga ditambahkan.",
    () => {
      setOpen(false);
    },
  );
  const { execute, result, isExecuting, reset } = useAction(saveFamilyMemberAction, {
    onSuccess: done,
  });
  const errors = form.formState.errors;
  const title = member ? `Ubah ${member.fullName}` : "Tambah anggota keluarga";
  const trigger: ReactNode = member ? (
    <EditTrigger label="Ubah" title={title} />
  ) : (
    <Button type="button" size="sm" variant="outline">
      <Icon icon={PlusSignIcon} size={16} />
      Tambah anggota keluarga
    </Button>
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(values());
        reset();
        setOpen(next);
      }}
      title={title}
      icon={member ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={trigger}
    >
      <form
        noValidate
        aria-label="Anggota keluarga"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Nama lengkap"
            error={errors.fullName?.message}
            {...form.register("fullName")}
          />
          <ChoiceField
            control={form.control}
            name="relation"
            id="keluarga-hubungan"
            label="Hubungan keluarga"
            options={options(FAMILY_RELATIONS, FAMILY_RELATION_LABEL)}
          />
          <TextField
            label="Tanggal lahir"
            type="date"
            error={errors.birthDate?.message}
            {...form.register("birthDate")}
          />
          <Controller
            control={form.control}
            name="isDependent"
            render={({ field }) => (
              <div className="flex min-h-11 items-center gap-2 sm:mt-6">
                <Checkbox
                  id="keluarga-tanggungan"
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                  }}
                  className="size-5"
                />
                <Label htmlFor="keluarga-tanggungan" className="font-normal">
                  Tanggungan (BPJS dan pajak)
                </Label>
              </div>
            )}
          />
        </div>
        <ServerError message={result.serverError} />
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

export function RemoveFamilyMemberButton({ member }: { member: EmployeeFamilyMember }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(removeFamilyMemberAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Anggota keluarga dihapus.");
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
      title={`Hapus ${member.fullName}?`}
      description="Data keluarga ini hilang dari profil karyawan."
      confirmLabel="Ya, hapus"
      busyLabel="Menghapus"
      icon={Delete02Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: member.id });
      }}
      trigger={
        <Button
          type="button"
          size="sm"
          variant="danger-outline"
          aria-label={`Hapus ${member.fullName}`}
        >
          <Icon icon={Delete02Icon} size={16} />
          Hapus
        </Button>
      }
    />
  );
}

export function SensitiveDialog({ file }: { file: EmployeeFile }) {
  const [open, setOpen] = useState(false);
  const values = (): SensitiveInput => ({
    userId: file.id,
    nik: file.sensitive?.nik ?? "",
    npwp: file.sensitive?.npwp ?? "",
    bankName: file.sensitive?.bankName ?? "",
    bankAccountNumber: file.sensitive?.bankAccountNumber ?? "",
    bankAccountName: file.sensitive?.bankAccountName ?? "",
    bpjsKesehatan: file.sensitive?.bpjsKesehatan ?? "",
    bpjsKetenagakerjaan: file.sensitive?.bpjsKetenagakerjaan ?? "",
  });
  const form = useForm<SensitiveInput>({
    resolver: zodResolver(sensitiveSchema, undefined, { raw: true }),
    defaultValues: values(),
  });
  const done = useSave("Data rekening dan identitas disimpan.", () => {
    setOpen(false);
  });
  const { execute, result, isExecuting, reset } = useAction(saveSensitiveAction, {
    onSuccess: done,
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(values());
        reset();
        setOpen(next);
      }}
      title="Ubah rekening dan identitas"
      description="Hanya terlihat oleh Anda, owner, dan keuangan."
      icon={UserAccountIcon}
      busy={isExecuting}
      trigger={<EditTrigger label="Ubah" title="Ubah rekening dan identitas" />}
    >
      <form
        noValidate
        aria-label="Rekening dan identitas"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="NIK (KTP)"
            inputMode="numeric"
            error={errors.nik?.message}
            {...form.register("nik")}
          />
          <TextField
            label="NPWP"
            inputMode="numeric"
            error={errors.npwp?.message}
            {...form.register("npwp")}
          />
          <TextField
            label="Nama bank"
            placeholder="Contoh: BCA"
            error={errors.bankName?.message}
            {...form.register("bankName")}
          />
          <TextField
            label="Nomor rekening"
            inputMode="numeric"
            error={errors.bankAccountNumber?.message}
            {...form.register("bankAccountNumber")}
          />
          <TextField
            label="Nama pemilik rekening"
            error={errors.bankAccountName?.message}
            {...form.register("bankAccountName")}
          />
          <TextField
            label="Nomor BPJS Kesehatan"
            inputMode="numeric"
            error={errors.bpjsKesehatan?.message}
            {...form.register("bpjsKesehatan")}
          />
          <TextField
            label="Nomor BPJS Ketenagakerjaan"
            inputMode="numeric"
            error={errors.bpjsKetenagakerjaan?.message}
            {...form.register("bpjsKetenagakerjaan")}
          />
        </div>
        <ServerError message={result.serverError} />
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
