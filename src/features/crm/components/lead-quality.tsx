"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { ArrowRight01Icon, MessageMultiple01Icon, Tag01Icon } from "@hugeicons/core-free-icons";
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
import {
  LEAD_STAGE_LABEL,
  LEAD_TEMPERATURE_LABEL,
  LEAD_TEMPERATURE_TONE,
  LEAD_TEMPERATURES,
  MAX_LEAD_TAGS,
  type LeadStage,
  type LeadTemperature,
} from "@/config/crm";
import { cn } from "@/lib/utils";
import { logWhatsappAction, saveLeadLabelsAction } from "../actions";
import { leadLabelsSchema, type LeadLabelsInput, type LeadLabelsOutput } from "../schemas";
import type { WaTemplate } from "../types";
import { fillTemplate, templatesForStage, whatsAppLink, type TemplateValues } from "../utils";

export function TemperatureBadge({ temperature }: { temperature: LeadTemperature | null }) {
  if (!temperature) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
        LEAD_TEMPERATURE_TONE[temperature],
      )}
    >
      {LEAD_TEMPERATURE_LABEL[temperature]}
    </span>
  );
}

export function TagList({ tags, label }: { tags: readonly string[]; label: string }) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <li
          key={tag}
          className="rounded-md border border-(--line-strong) bg-(--band-soft) px-1.5 py-0.5 text-[0.6875rem] font-medium"
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}

export function LeadLabelsDialog({
  leadId,
  temperature,
  tags,
}: {
  leadId: string;
  temperature: LeadTemperature | null;
  tags: readonly string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const defaults = (): LeadLabelsInput => ({ leadId, temperature, tags: tags.join(", ") });
  const form = useForm<LeadLabelsInput, unknown, LeadLabelsOutput>({
    resolver: zodResolver(leadLabelsSchema),
    defaultValues: defaults(),
  });
  const { execute, result, isExecuting, reset } = useAction(saveLeadLabelsAction, {
    onSuccess() {
      toast.success("Label lead tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults());
        else reset();
      }}
      title="Label lead"
      icon={Tag01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Tag01Icon} size={18} />
          Ubah label
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Label lead"
        className="grid gap-4 pt-1"
        onSubmit={(event) => {
          void form.handleSubmit(() => {
            execute(form.getValues());
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="temperature"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="lead-suhu">Suhu lead</Label>
              <Select
                value={field.value ?? "tanpa"}
                onValueChange={(value) => {
                  field.onChange(value === "tanpa" ? null : value);
                }}
              >
                <SelectTrigger id="lead-suhu" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="tanpa" className="min-h-10">
                    Belum dinilai
                  </SelectItem>
                  {LEAD_TEMPERATURES.map((item) => (
                    <SelectItem key={item} value={item} className="min-h-10">
                      {LEAD_TEMPERATURE_LABEL[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <TextField
          label="Tag"
          hint={`Pisahkan dengan koma, maksimal ${String(MAX_LEAD_TAGS)} tag.`}
          error={form.formState.errors.tags?.message}
          {...form.register("tags")}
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
          saveLabel="Simpan label"
        />
      </form>
    </FormDialog>
  );
}

export function WhatsAppDialog({
  leadId,
  phone,
  stage,
  templates,
  values,
  className,
}: {
  leadId: string;
  phone: string;
  stage: LeadStage;
  templates: readonly WaTemplate[];
  values: TemplateValues;
  className: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute } = useAction(logWhatsappAction, {
    onSuccess() {
      toast.success("Aktivitas WhatsApp tercatat.");
      router.refresh();
    },
    onError() {
      toast.error("Aktivitas WhatsApp gagal dicatat. Catat manual di riwayat.");
    },
  });
  const shown = templatesForStage(templates, stage);
  const send = (templateId: string | null) => {
    execute({ leadId, clientId: crypto.randomUUID(), templateId });
    window.setTimeout(() => {
      setOpen(false);
    }, 0);
  };
  const link =
    "hit-44 inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors motion-safe:active:scale-95";

  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Kirim WhatsApp"
      description="Pesan terbuka di WhatsApp dan tercatat di riwayat lead."
      icon={MessageMultiple01Icon}
      trigger={
        <button type="button" className={className}>
          <Icon icon={MessageMultiple01Icon} size={16} />
          WhatsApp
        </button>
      }
    >
      <div className="grid gap-3 pt-1">
        {shown.length > 0 ? (
          <ul aria-label="Template pesan" className="grid gap-2">
            {shown.map((template) => {
              const text = fillTemplate(template.body, values);
              return (
                <li
                  key={template.id}
                  aria-label={template.title}
                  className="grid gap-2 rounded-xl border border-(--line-strong) p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[0.8125rem] font-semibold">{template.title}</p>
                    <span className="text-[0.6875rem] text-muted-foreground">
                      {template.stage ? LEAD_STAGE_LABEL[template.stage] : "Semua tahap"}
                    </span>
                  </div>
                  <p className="text-xs whitespace-pre-line text-muted-foreground">{text}</p>
                  <a
                    href={whatsAppLink(phone, text)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Kirim ${template.title}`}
                    onClick={() => {
                      send(template.id);
                    }}
                    className={cn(
                      link,
                      "justify-self-end bg-success-100 text-success-800 hover:bg-success-200 dark:bg-success-900/60 dark:text-success-100",
                    )}
                  >
                    Kirim
                    <Icon icon={ArrowRight01Icon} size={14} className="arrow-nudge" />
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Belum ada template untuk tahap ini.</p>
        )}
        <div className="sticky bottom-0 -mx-5 mt-5 grid grid-cols-2 gap-2.5 border-t border-border bg-popover px-5 py-3.5 sm:-mx-6 sm:flex sm:justify-end sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            className="sm:min-w-28"
            onClick={() => {
              setOpen(false);
            }}
          >
            Tutup
          </Button>
          <Button asChild variant="outline" className="sm:min-w-28">
            <a
              href={whatsAppLink(phone)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                send(null);
              }}
            >
              Tanpa template
            </a>
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
