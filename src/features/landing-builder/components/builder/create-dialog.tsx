"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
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
import { slugify } from "@/lib/utils/slug";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { createLandingPageAction } from "../../actions/builder";
import { createLandingPageSchema, type CreateLandingPageInput } from "../../schemas/builder";

export function CreateLandingDialog({ projects }: { projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const form = useForm<CreateLandingPageInput>({
    resolver: zodResolver(createLandingPageSchema),
    defaultValues: { title: "", slug: "", projectId: projects[0]?.id ?? "" },
  });
  const { execute, isExecuting, result, reset } = useAction(createLandingPageAction, {
    onSuccess({ data }) {
      toast.success("Landing page dibuat sebagai draf.");
      setOpen(false);
      router.push(`/cms/landing-page/${data.id}`);
    },
  });
  const titleField = form.register("title");
  const errors = form.formState.errors;

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          form.reset();
          setSlugTouched(false);
          reset();
        }
        setOpen(next);
      }}
      title="Buat landing page"
      description="Blok bawaan langsung terisi dari data proyek. Status awal draf."
      icon={PlusSignIcon}
      busy={isExecuting}
      trigger={
        <Button>
          <Icon icon={PlusSignIcon} aria-hidden="true" />
          Buat landing page
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Form buat landing page"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <TextField
          label="Judul internal"
          hint="Contoh: SGV iklan Januari. Tidak tampil ke pengunjung."
          error={errors.title?.message}
          {...titleField}
          onChange={(event) => {
            void titleField.onChange(event);
            if (!slugTouched) form.setValue("slug", slugify(event.target.value));
          }}
        />
        <TextField
          label="Slug (alamat halaman)"
          hint="Muncul di alamat /lp/slug."
          error={errors.slug?.message}
          {...form.register("slug", {
            onChange: () => {
              setSlugTouched(true);
            },
          })}
        />
        <Controller
          control={form.control}
          name="projectId"
          render={({ field, fieldState }) => (
            <div className="grid gap-1.5">
              <Label htmlFor="lp-baru-proyek">Proyek</Label>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="lp-baru-proyek" className="h-11 w-full rounded-md px-3">
                  <SelectValue placeholder="Pilih proyek" />
                </SelectTrigger>
                <SelectContent position="popper">
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id} className="min-h-10">
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldState.error ? (
                <p className="text-sm text-destructive">{fieldState.error.message}</p>
              ) : null}
            </div>
          )}
        />
        {result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          saveLabel="Buat"
          busyLabel="Membuat"
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}
