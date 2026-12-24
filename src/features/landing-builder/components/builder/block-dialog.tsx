"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { z } from "zod";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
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
import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { saveLandingBlockAction } from "../../actions/builder";
import { LP_BLOCK_SCHEMAS, type LpBlockType } from "../../schemas/blocks";
import { LP_BLOCK_LABEL } from "../../schemas/builder";

type ScalarName =
  | "title"
  | "headline"
  | "subheadline"
  | "ctaLabel"
  | "text"
  | "endsOn"
  | "terms"
  | "description"
  | "message";

export interface BlockValues {
  title: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  imageId: string;
  text: string;
  endsOn: string;
  terms: string;
  description: string;
  message: string;
  items: Record<string, string>[];
}

interface FieldSpec {
  name: ScalarName;
  label: string;
  kind?: "text" | "textarea" | "date";
  hint?: string;
}

interface ListSpec {
  label: string;
  addLabel: string;
  max: number;
  fields: { name: string; label: string; kind?: "text" | "textarea" }[];
}

const TITLE: FieldSpec = { name: "title", label: "Judul bagian" };
const FROM_PROJECT = "Isi bagian ini diambil dari data proyek.";

const FORMS: Record<
  LpBlockType,
  { fields: FieldSpec[]; list?: ListSpec; image?: boolean; note?: string }
> = {
  hero: {
    image: true,
    fields: [
      {
        name: "headline",
        label: "Judul utama",
        hint: "Tampil sebagai judul halaman. Maksimal 90 karakter.",
      },
      { name: "subheadline", label: "Keterangan (opsional)", kind: "textarea" },
      { name: "ctaLabel", label: "Label tombol form" },
    ],
  },
  keunggulan: {
    fields: [TITLE],
    list: {
      label: "Poin keunggulan",
      addLabel: "Tambah poin",
      max: 6,
      fields: [
        { name: "title", label: "Judul poin" },
        { name: "text", label: "Isi poin", kind: "textarea" },
      ],
    },
  },
  tipe_unit: { fields: [TITLE], note: FROM_PROJECT },
  galeri: { fields: [TITLE], note: FROM_PROJECT },
  lokasi: { fields: [TITLE], note: FROM_PROJECT },
  simulasi_kpr: { fields: [TITLE], note: "Memakai harga terendah dari tipe unit proyek." },
  promo: {
    fields: [
      TITLE,
      { name: "text", label: "Isi promo", kind: "textarea" },
      {
        name: "endsOn",
        label: "Berlaku sampai (opsional)",
        kind: "date",
        hint: "Blok promo hilang sendiri setelah tanggal ini.",
      },
      { name: "terms", label: "Syarat promo (opsional)", kind: "textarea" },
    ],
  },
  testimoni: {
    fields: [TITLE],
    note: "Hanya testimoni asli dari pembeli yang sudah setuju namanya ditampilkan.",
    list: {
      label: "Testimoni",
      addLabel: "Tambah testimoni",
      max: 6,
      fields: [
        { name: "name", label: "Nama" },
        { name: "detail", label: "Keterangan (opsional)" },
        { name: "quote", label: "Kutipan", kind: "textarea" },
      ],
    },
  },
  faq: {
    fields: [TITLE],
    note: "Kosongkan daftar untuk memakai FAQ proyek.",
    list: {
      label: "Pertanyaan",
      addLabel: "Tambah pertanyaan",
      max: 12,
      fields: [
        { name: "question", label: "Pertanyaan" },
        { name: "answer", label: "Jawaban", kind: "textarea" },
      ],
    },
  },
  form_lead: {
    fields: [TITLE, { name: "description", label: "Keterangan (opsional)", kind: "textarea" }],
  },
  cta_wa: {
    fields: [
      TITLE,
      { name: "text", label: "Keterangan (opsional)", kind: "textarea" },
      { name: "message", label: "Pesan awal WhatsApp", kind: "textarea" },
    ],
  },
};

const COVER = "sampul";

function clean(values: BlockValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === "items") continue;
    if (typeof value === "string" && value.trim() !== "" && value !== COVER) out[key] = value;
  }
  out.items = values.items.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([, v]) => v.trim() !== "")),
  );
  return out;
}

export function toBlockValues(content: Record<string, unknown>): BlockValues {
  const text = (key: string) => {
    const value = content[key];
    return typeof value === "string" ? value : "";
  };
  const items = Array.isArray(content.items)
    ? content.items.map((row: unknown) =>
        Object.fromEntries(
          Object.entries(row && typeof row === "object" ? row : {}).map(([k, v]) => [
            k,
            typeof v === "string" ? v : "",
          ]),
        ),
      )
    : [];
  return {
    title: text("title"),
    headline: text("headline"),
    subheadline: text("subheadline"),
    ctaLabel: text("ctaLabel"),
    imageId: text("imageId") || COVER,
    text: text("text"),
    endsOn: text("endsOn"),
    terms: text("terms"),
    description: text("description"),
    message: text("message"),
    items,
  };
}

export function BlockDialog({
  open,
  onOpenChange,
  pageId,
  type,
  block,
  images,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageId: string;
  type: LpBlockType;
  block?: { id: string; content: Record<string, unknown> };
  images: { id: string; alt: string }[];
}) {
  const router = useRouter();
  const formId = useId();
  const spec = FORMS[type];
  const form = useForm<BlockValues>({
    resolver: zodResolver(
      z.preprocess((value: BlockValues) => clean(value), LP_BLOCK_SCHEMAS[type]),
    ) as unknown as Resolver<BlockValues>,
    defaultValues: toBlockValues(block?.content ?? {}),
  });
  const items = useFieldArray({ control: form.control, name: "items" });
  const { execute, isExecuting, result, reset } = useAction(saveLandingBlockAction, {
    onSuccess() {
      toast.success(block ? "Blok tersimpan." : "Blok ditambahkan.");
      onOpenChange(false);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const listError = errors.items?.message ?? errors.items?.root?.message;

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          form.reset(toBlockValues(block?.content ?? {}));
          reset();
        }
        onOpenChange(next);
      }}
      title={block ? `Ubah ${LP_BLOCK_LABEL[type]}` : `Tambah ${LP_BLOCK_LABEL[type]}`}
      description={spec.note}
      busy={isExecuting}
      icon={block ? undefined : PlusSignIcon}
    >
      <form
        id={formId}
        noValidate
        aria-label={`Form blok ${LP_BLOCK_LABEL[type]}`}
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit(() => {
            execute({ id: block?.id, pageId, type, content: clean(form.getValues()) });
          })(event);
        }}
      >
        {spec.image ? (
          <Controller
            control={form.control}
            name="imageId"
            render={({ field }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`${formId}-foto`}>Foto latar</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={`${formId}-foto`} className="h-11 w-full rounded-md px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={COVER} className="min-h-10">
                      Foto sampul proyek
                    </SelectItem>
                    {images.map((image) => (
                      <SelectItem key={image.id} value={image.id} className="min-h-10">
                        {image.alt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
        ) : null}
        {spec.fields.map((field) =>
          field.kind === "textarea" ? (
            <div key={field.name} className="grid gap-1.5">
              <Label htmlFor={`${formId}-${field.name}`}>{field.label}</Label>
              <Textarea
                id={`${formId}-${field.name}`}
                rows={3}
                aria-invalid={errors[field.name] ? true : undefined}
                {...form.register(field.name)}
              />
              {errors[field.name] ? (
                <p className="text-sm text-destructive">{errors[field.name]?.message}</p>
              ) : null}
            </div>
          ) : (
            <TextField
              key={field.name}
              label={field.label}
              type={field.kind === "date" ? "date" : "text"}
              hint={field.hint}
              error={errors[field.name]?.message}
              {...form.register(field.name)}
            />
          ),
        )}
        {spec.list ? (
          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-semibold">{spec.list.label}</legend>
            {items.fields.map((row, index) => (
              <div key={row.id} className="grid gap-3 rounded-lg border p-3">
                {spec.list?.fields.map((field) => {
                  const error = errors.items?.[index]?.[field.name]?.message;
                  const id = `${formId}-${String(index)}-${field.name}`;
                  return field.kind === "textarea" ? (
                    <div key={field.name} className="grid gap-1.5">
                      <Label htmlFor={id}>
                        {field.label} {String(index + 1)}
                      </Label>
                      <Textarea
                        id={id}
                        rows={2}
                        aria-invalid={error ? true : undefined}
                        {...form.register(`items.${index}.${field.name}`)}
                      />
                      {error ? <p className="text-sm text-destructive">{error}</p> : null}
                    </div>
                  ) : (
                    <TextField
                      key={field.name}
                      label={`${field.label} ${String(index + 1)}`}
                      error={error}
                      {...form.register(`items.${index}.${field.name}`)}
                    />
                  );
                })}
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      items.remove(index);
                    }}
                  >
                    <Icon icon={Delete02Icon} aria-hidden="true" />
                    Hapus baris {String(index + 1)}
                  </Button>
                </div>
              </div>
            ))}
            {listError ? <p className="text-sm text-destructive">{listError}</p> : null}
            {items.fields.length < spec.list.max ? (
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    items.append(
                      Object.fromEntries(spec.list?.fields.map((field) => [field.name, ""]) ?? []),
                    );
                  }}
                >
                  <Icon icon={PlusSignIcon} aria-hidden="true" />
                  {spec.list.addLabel}
                </Button>
              </div>
            ) : null}
          </fieldset>
        ) : null}
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            onOpenChange(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
