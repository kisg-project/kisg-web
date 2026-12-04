"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  MessageEdit01Icon,
  PencilEdit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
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
import { LEAD_STAGE_LABEL, LEAD_STAGES, WA_PLACEHOLDERS, type LeadStage } from "@/config/crm";
import { removeWaTemplateAction, saveWaTemplateAction } from "../actions";
import { waTemplateSchema, type WaTemplateInput } from "../schemas";
import type { WaTemplate } from "../types";

const stageLabel = (stage: LeadStage | null) => (stage ? LEAD_STAGE_LABEL[stage] : "Semua tahap");

export function WaTemplateDialog({ template }: { template?: WaTemplate }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const defaults = (): WaTemplateInput => ({
    ...(template ? { id: template.id } : {}),
    stage: template?.stage ?? "semua",
    title: template?.title ?? "",
    body: template?.body ?? "",
  });
  const form = useForm<WaTemplateInput>({
    resolver: zodResolver(waTemplateSchema),
    defaultValues: defaults(),
  });
  const { execute, result, isExecuting, reset } = useAction(saveWaTemplateAction, {
    onSuccess() {
      toast.success("Template tersimpan.");
      setOpen(false);
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults());
        else reset();
      }}
      title={template ? "Ubah template" : "Tambah template"}
      description={`Penanda yang bisa dipakai: ${WA_PLACEHOLDERS.join(", ")}.`}
      icon={template ? PencilEdit02Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        template ? (
          <button
            type="button"
            aria-label={`Ubah template ${template.title}`}
            className="hit-44 grid size-8 shrink-0 place-items-center rounded-lg border border-(--line-strong) bg-card text-muted-foreground transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800"
          >
            <Icon icon={PencilEdit02Icon} size={16} />
          </button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={18} />
            Tambah template
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label="Template WhatsApp"
        className="grid gap-4 pt-1"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="stage"
          render={({ field }) => (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="template-tahap">Tahap</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="template-tahap" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="semua" className="min-h-10">
                    Semua tahap
                  </SelectItem>
                  {LEAD_STAGES.filter((stage) => stage !== "batal").map((stage) => (
                    <SelectItem key={stage} value={stage} className="min-h-10">
                      {LEAD_STAGE_LABEL[stage]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <TextField label="Judul" error={errors.title?.message} {...form.register("title")} />
        <div className="grid gap-1.5">
          <Label htmlFor="template-isi">Isi pesan</Label>
          <Textarea
            id="template-isi"
            rows={5}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={errors.body ? "template-isi-error" : undefined}
            {...form.register("body")}
          />
          {errors.body?.message ? (
            <p id="template-isi-error" className="text-sm text-destructive">
              {errors.body.message}
            </p>
          ) : null}
        </div>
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
          saveLabel="Simpan template"
        />
      </form>
    </FormDialog>
  );
}

function RemoveWaTemplate({ template }: { template: WaTemplate }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, result, isExecuting } = useAction(removeWaTemplateAction, {
    onSuccess() {
      toast.success("Template dihapus.");
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Hapus template?"
      description={`Template "${template.title}" tidak muncul lagi di pilihan pesan.`}
      confirmLabel="Ya, hapus"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: template.id });
      }}
      trigger={
        <button
          type="button"
          aria-label={`Hapus template ${template.title}`}
          className="hit-44 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-danger-50 hover:text-danger-700"
        >
          <Icon icon={Delete02Icon} size={16} />
        </button>
      }
    />
  );
}

export function WaTemplateList({ templates }: { templates: readonly WaTemplate[] }) {
  if (templates.length === 0) {
    return (
      <EmptyState
        icon={MessageEdit01Icon}
        title="Belum ada template"
        description="Tambah template supaya marketing bisa kirim pesan dengan sekali ketuk."
      />
    );
  }
  const order: (LeadStage | null)[] = [null, ...LEAD_STAGES];
  const groups = order
    .map((stage) => ({ stage, items: templates.filter((item) => item.stage === stage) }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        <section
          key={group.stage ?? "semua"}
          aria-label={stageLabel(group.stage)}
          className="overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          <h2 className="border-b border-(--line-strong) bg-(--band-soft) px-4 py-2 text-xs font-semibold">
            {stageLabel(group.stage)}
          </h2>
          <ul className="divide-y divide-(--line-soft)">
            {group.items.map((template) => (
              <li
                key={template.id}
                aria-label={template.title}
                className="flex items-start gap-3 px-4 py-3"
              >
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="text-[0.8125rem] font-semibold">{template.title}</p>
                  <p className="text-xs whitespace-pre-line text-muted-foreground">
                    {template.body}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <WaTemplateDialog template={template} />
                  <RemoveWaTemplate template={template} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
