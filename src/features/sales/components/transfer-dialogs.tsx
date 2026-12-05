"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { ArrowDataTransferHorizontalIcon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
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
import { formatRupiah } from "@/lib/format";
import { requestUnitTransferAction } from "../actions";
import type { UnitOption } from "../queries";
import { transferRequestSchema, type TransferRequestInput } from "../schemas";

export function UnitTransferDialog({
  dealId,
  code,
  units,
}: {
  dealId: string;
  code: string;
  units: readonly UnitOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = (): TransferRequestInput => ({ dealId, unitId: "", reason: "" });
  const form = useForm<TransferRequestInput>({
    resolver: zodResolver(transferRequestSchema),
    defaultValues: blank(),
  });
  const { execute, isExecuting, result, reset } = useAction(requestUnitTransferAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Pindah unit diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const title = `Ajukan pindah unit ${code}`;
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
      title={title}
      description="Uang yang sudah masuk terbawa ke booking baru. SPR dan PPJB dibuat ulang untuk unit tujuan."
      icon={ArrowDataTransferHorizontalIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={title}>
          <Icon icon={ArrowDataTransferHorizontalIcon} size={16} />
          Ajukan pindah unit
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Pindah unit"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            execute(values);
          })(event);
        }}
      >
        <Controller
          control={form.control}
          name="unitId"
          render={({ field, fieldState }) => (
            <div className="grid gap-1.5">
              <Label htmlFor={`unit-tujuan-${dealId}`}>Unit tujuan</Label>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger
                  id={`unit-tujuan-${dealId}`}
                  className="h-11 w-full rounded-md px-3"
                  aria-invalid={fieldState.error ? true : undefined}
                >
                  <SelectValue
                    placeholder={units.length ? "Pilih unit" : "Tidak ada unit tersedia"}
                  />
                </SelectTrigger>
                <SelectContent position="popper">
                  {units.map((unit) => (
                    <SelectItem key={unit.id} value={unit.id} className="min-h-10">
                      {unit.code}, {unit.projectName}, {formatRupiah(unit.price)}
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
        <div className="grid gap-1.5">
          <Label htmlFor={`alasan-pindah-${dealId}`}>Alasan pindah unit</Label>
          <Textarea
            id={`alasan-pindah-${dealId}`}
            rows={3}
            maxLength={500}
            aria-invalid={errors.reason ? true : undefined}
            {...form.register("reason")}
          />
          {errors.reason?.message ? (
            <p className="text-sm text-destructive">{errors.reason.message}</p>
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
          saveLabel="Ajukan pindah unit"
          busyLabel="Mengajukan"
        />
      </form>
    </FormDialog>
  );
}
