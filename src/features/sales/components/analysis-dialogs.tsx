"use client";

import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { Download04Icon, UserSearch01Icon } from "@hugeicons/core-free-icons";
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
import { KPR_DEFAULTS } from "@/config/kpr";
import {
  EMPLOYMENT_LABEL,
  EMPLOYMENT_TYPES,
  MARITAL_LABEL,
  MARITAL_STATUSES,
  RECOMMENDATION_LABEL,
} from "@/config/sales";
import { formatRupiah } from "@/lib/format";
import { requestAnalysisAction } from "../actions";
import type { AnalysisRulesData, ConsumerAnalysis, OfferUnit } from "../queries";
import {
  consumerAnalysisSchema,
  type ConsumerAnalysisInput,
  type ConsumerAnalysisValues,
} from "../schemas";
import { analyzeConsumer, type AnalysisResult } from "../utils/analysis";

const NO_UNIT = "tanpa";

function digits(value: unknown): number {
  return typeof value === "string" ? Number(value.replace(/\D/g, "")) || 0 : Number(value ?? 0);
}

function decimal(value: unknown): number {
  return typeof value === "string" ? Number(value.replace(",", ".")) || 0 : Number(value ?? 0);
}

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-xs font-semibold text-muted-foreground">{title}</legend>
      {children}
    </fieldset>
  );
}

function AnalysisSummary({ result, maxRatio }: { result: AnalysisResult; maxRatio: number }) {
  const rows: [string, string][] = [
    ["Total penghasilan", formatRupiah(result.totalIncome)],
    ["Rasio cicilan sekarang", percent(result.currentRatio)],
    ["Kemampuan cicilan maksimal", `${formatRupiah(result.maxInstallment)} per bulan`],
    ["Uang muka minimal", formatRupiah(result.minDownPayment)],
    ["Perkiraan angsuran KPR", `${formatRupiah(result.kprInstallment)} per bulan`],
    [`Rasio dengan KPR (batas ${percent(maxRatio)})`, percent(result.kprRatio)],
    ["Harga rumah terjangkau", formatRupiah(result.affordablePrice)],
  ];
  return (
    <section
      aria-label="Hasil analisa"
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-(--band-soft) p-3"
    >
      <dl className="grid gap-1.5 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-(--line-strong) pt-2 text-sm font-semibold">
        Rekomendasi: {RECOMMENDATION_LABEL[result.recommendation]}
      </p>
      {result.reasons.length > 0 ? (
        <ul aria-label="Catatan analisa" className="grid list-disc gap-1 pl-4 text-xs">
          {result.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function ConsumerAnalysisDialog({
  lead,
  units,
  rules,
}: {
  lead: { id: string; name: string };
  units: readonly OfferUnit[];
  rules: AnalysisRulesData;
}) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const blank = (): ConsumerAnalysisInput => ({
    leadId: lead.id,
    unitId: "",
    price: "",
    fullName: lead.name,
    nik: "",
    birthDate: "",
    maritalStatus: "lajang",
    dependents: "0",
    address: "",
    employmentType: "karyawan_tetap",
    employer: "",
    jobTitle: "",
    workYears: "",
    monthlyIncome: "",
    spouseIncome: "",
    otherIncome: "",
    existingInstallments: "",
    livingCost: "",
    dpCapacity: "",
    kprTenorYears: String(KPR_DEFAULTS.tenorYears),
    kprRatePercent: String(KPR_DEFAULTS.floatingRatePercent),
    conclusion: "",
  });
  const form = useForm<ConsumerAnalysisInput, unknown, ConsumerAnalysisValues>({
    resolver: zodResolver(consumerAnalysisSchema),
    defaultValues: blank(),
  });
  const values = useWatch({ control: form.control });
  const unit = units.find((item) => item.id === values.unitId);
  const price = unit?.price ?? digits(values.price);
  const income = digits(values.monthlyIncome);
  const result =
    price > 0 && income > 0
      ? analyzeConsumer(
          {
            price,
            employment: values.employmentType ?? "lainnya",
            monthlyIncome: income,
            spouseIncome: digits(values.spouseIncome),
            otherIncome: digits(values.otherIncome),
            existingInstallments: digits(values.existingInstallments),
            livingCost: digits(values.livingCost),
            dpCapacity: digits(values.dpCapacity),
            kprTenorYears: Math.min(Math.max(Math.trunc(digits(values.kprTenorYears)), 1), 30),
            kprRatePercent: Math.min(Math.max(decimal(values.kprRatePercent), 0), 30),
          },
          rules,
        )
      : null;
  const {
    execute,
    isExecuting,
    result: action,
    reset,
  } = useAction(requestAnalysisAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Analisa konsumen diajukan untuk persetujuan.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const label = `Analisa konsumen ${lead.name}`;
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
      title={label}
      description="Diajukan ke manajer marketing, lalu owner."
      icon={UserSearch01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={label}>
          <Icon icon={UserSearch01Icon} size={16} />
          Analisa
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Analisa konsumen"
        className="grid gap-5"
        onSubmit={(event) => {
          void form.handleSubmit((data) => {
            execute(data);
          })(event);
        }}
      >
        <Group title="Data diri">
          <TextField
            label="Nama sesuai KTP"
            autoComplete="off"
            error={errors.fullName?.message}
            {...form.register("fullName")}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="NIK (opsional)"
              inputMode="numeric"
              maxLength={16}
              error={errors.nik?.message}
              {...form.register("nik")}
            />
            <TextField
              label="Tanggal lahir (opsional)"
              type="date"
              error={errors.birthDate?.message}
              {...form.register("birthDate")}
            />
            <Controller
              control={form.control}
              name="maritalStatus"
              render={({ field }) => (
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${uid}-nikah`}>Status pernikahan</Label>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={`${uid}-nikah`} className="h-11 w-full rounded-md px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {MARITAL_STATUSES.map((item) => (
                        <SelectItem key={item} value={item} className="min-h-10">
                          {MARITAL_LABEL[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            <TextField
              label="Jumlah tanggungan"
              inputMode="numeric"
              error={errors.dependents?.message}
              {...form.register("dependents")}
            />
          </div>
          <TextField
            label="Alamat (opsional)"
            error={errors.address?.message}
            {...form.register("address")}
          />
        </Group>

        <Group title="Pekerjaan">
          <div className="grid gap-3 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="employmentType"
              render={({ field }) => (
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${uid}-kerja`}>Jenis pekerjaan</Label>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={`${uid}-kerja`} className="h-11 w-full rounded-md px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {EMPLOYMENT_TYPES.map((item) => (
                        <SelectItem key={item} value={item} className="min-h-10">
                          {EMPLOYMENT_LABEL[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            <TextField
              label="Tempat kerja atau usaha"
              error={errors.employer?.message}
              {...form.register("employer")}
            />
            <TextField
              label="Jabatan"
              error={errors.jobTitle?.message}
              {...form.register("jobTitle")}
            />
            <TextField
              label="Lama bekerja (tahun)"
              inputMode="decimal"
              error={errors.workYears?.message}
              {...form.register("workYears")}
            />
          </div>
        </Group>

        <Group title="Penghasilan dan pengeluaran per bulan">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Penghasilan per bulan (Rp)"
              inputMode="numeric"
              error={errors.monthlyIncome?.message}
              {...form.register("monthlyIncome")}
            />
            <TextField
              label="Penghasilan pasangan (Rp)"
              inputMode="numeric"
              error={errors.spouseIncome?.message}
              {...form.register("spouseIncome")}
            />
            <TextField
              label="Penghasilan lain (Rp)"
              inputMode="numeric"
              error={errors.otherIncome?.message}
              {...form.register("otherIncome")}
            />
            <TextField
              label="Cicilan berjalan (Rp)"
              inputMode="numeric"
              error={errors.existingInstallments?.message}
              {...form.register("existingInstallments")}
            />
            <TextField
              label="Biaya hidup (Rp)"
              inputMode="numeric"
              error={errors.livingCost?.message}
              {...form.register("livingCost")}
            />
          </div>
        </Group>

        <Group title="Rumah dan uang muka">
          <Controller
            control={form.control}
            name="unitId"
            render={({ field }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`${uid}-unit`}>Unit</Label>
                <Select
                  value={field.value || NO_UNIT}
                  onValueChange={(value) => {
                    field.onChange(value === NO_UNIT ? "" : value);
                  }}
                >
                  <SelectTrigger id={`${uid}-unit`} className="h-11 w-full rounded-md px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={NO_UNIT} className="min-h-10">
                      Belum pilih unit
                    </SelectItem>
                    {units.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="min-h-10">
                        {`${item.code}, ${item.projectName}, ${formatRupiah(item.price)}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {unit ? null : (
              <TextField
                label="Harga rumah (Rp)"
                inputMode="numeric"
                error={errors.price?.message}
                {...form.register("price")}
              />
            )}
            <TextField
              label="Kemampuan uang muka (Rp)"
              inputMode="numeric"
              error={errors.dpCapacity?.message}
              {...form.register("dpCapacity")}
            />
            <TextField
              label="Tenor KPR (tahun)"
              inputMode="numeric"
              error={errors.kprTenorYears?.message}
              {...form.register("kprTenorYears")}
            />
            <TextField
              label="Bunga KPR (% per tahun)"
              inputMode="decimal"
              error={errors.kprRatePercent?.message}
              {...form.register("kprRatePercent")}
            />
          </div>
        </Group>

        {result ? <AnalysisSummary result={result} maxRatio={rules.maxRatioPercent} /> : null}

        <div className="grid gap-1.5">
          <Label htmlFor={`${uid}-kesimpulan`}>Kesimpulan marketing</Label>
          <Textarea
            id={`${uid}-kesimpulan`}
            rows={3}
            maxLength={1000}
            aria-invalid={errors.conclusion ? true : undefined}
            {...form.register("conclusion")}
          />
          {errors.conclusion?.message ? (
            <p className="text-sm text-destructive">{errors.conclusion.message}</p>
          ) : null}
        </div>
        {action.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {action.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ajukan analisa"
          busyLabel="Mengajukan"
        />
      </form>
    </FormDialog>
  );
}

export function AnalysisPdfButton({
  analysis,
  verifyBase,
}: {
  analysis: ConsumerAnalysis;
  verifyBase: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-busy={busy}
      aria-label={`Unduh PDF ${analysis.number}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/analysis-pdf")
          .then(({ downloadAnalysisPdf }) => downloadAnalysisPdf(analysis, verifyBase))
          .catch(() => {
            toast.error("PDF analisa gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh PDF"}
    </Button>
  );
}
