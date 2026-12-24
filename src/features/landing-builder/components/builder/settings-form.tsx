"use client";

import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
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
import { saveLandingSettingsAction } from "../../actions/builder";
import {
  landingSettingsSchema,
  LP_STATUS_LABEL,
  LP_STATUSES,
  type LandingSettingsInput,
} from "../../schemas/builder";

export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const local = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  return local.toISOString().slice(0, 16);
}

export function fromLocalInput(value: string): string {
  return value ? `${value}:00+07:00` : "";
}

export function SettingsForm({
  initial,
  projects,
}: {
  initial: LandingSettingsInput;
  projects: { id: string; name: string; soldOut: boolean }[];
}) {
  const router = useRouter();
  const form = useForm<LandingSettingsInput>({
    resolver: zodResolver(landingSettingsSchema),
    defaultValues: { ...initial, publishAt: toLocalInput(initial.publishAt || null) },
  });
  const status = useWatch({ control: form.control, name: "status" });
  const seoTitle = useWatch({ control: form.control, name: "seoTitle" });
  const seoDescription = useWatch({ control: form.control, name: "seoDescription" });
  const { execute, isExecuting, result } = useAction(saveLandingSettingsAction, {
    onSuccess() {
      toast.success("Pengaturan landing page tersimpan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      aria-label="Pengaturan landing page"
      className="grid gap-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          execute({ ...values, publishAt: fromLocalInput(values.publishAt) });
        })(event);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Judul internal"
          error={errors.title?.message}
          {...form.register("title")}
        />
        <TextField
          label="Slug (alamat halaman)"
          hint="Muncul di alamat /lp/slug. Ganti slug membuat tautan iklan lama tidak berlaku."
          error={errors.slug?.message}
          {...form.register("slug")}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="projectId"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor="lp-proyek">Proyek</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="lp-proyek" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id} className="min-h-10">
                      {project.soldOut ? `${project.name} (sold out)` : project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <div className="grid gap-1.5">
              <Label htmlFor="lp-status">Status</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="lp-status" className="h-11 w-full rounded-md px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {LP_STATUSES.map((value) => (
                    <SelectItem key={value} value={value} className="min-h-10">
                      {LP_STATUS_LABEL[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
      </div>
      {status === "terjadwal" ? (
        <TextField
          label="Terbit pada (WIB)"
          type="datetime-local"
          error={errors.publishAt?.message}
          {...form.register("publishAt")}
        />
      ) : null}
      <TextField
        label="Judul SEO (opsional)"
        hint={`${String(seoTitle.length)}/70 karakter. Kosongkan untuk memakai judul utama hero.`}
        error={errors.seoTitle?.message}
        {...form.register("seoTitle")}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="lp-seo-deskripsi">Deskripsi SEO (opsional)</Label>
        <Textarea
          id="lp-seo-deskripsi"
          rows={2}
          aria-invalid={errors.seoDescription ? true : undefined}
          aria-describedby="lp-seo-deskripsi-info"
          {...form.register("seoDescription")}
        />
        <p id="lp-seo-deskripsi-info" className="text-xs text-muted-foreground">
          {seoDescription.length}/160 karakter. Kosongkan untuk dibuat otomatis dari hero dan harga.
        </p>
        {errors.seoDescription ? (
          <p className="text-sm text-destructive">{errors.seoDescription.message}</p>
        ) : null}
      </div>
      <Controller
        control={form.control}
        name="chatEnabled"
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Checkbox
              id="lp-chat"
              checked={field.value}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
              }}
              className="size-5"
            />
            <Label htmlFor="lp-chat" className="font-normal">
              Tampilkan tombol chat Jaka
            </Label>
          </div>
        )}
      />
      {result.serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {result.serverError}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isExecuting}>
          {isExecuting ? "Menyimpan" : "Simpan pengaturan"}
        </Button>
      </div>
    </form>
  );
}
