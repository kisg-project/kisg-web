"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { Calculator01Icon, Download04Icon } from "@hugeicons/core-free-icons";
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
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/config/sales";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import { createOfferAction } from "../actions";
import type { OfferRulesData, OfferUnit, Promo, SalesOffer } from "../queries";
import { offerSchema, type OfferFormInput, type OfferFormValues } from "../schemas";
import { calculateOffer, minDownPayment, type OfferOutcome } from "../utils/offer";
import { promoLabel } from "../utils/promo";

const NO_PROMO = "tanpa";

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

function digits(value: unknown): number {
  return typeof value === "string" ? Number(value.replace(/\D/g, "")) : Number(value ?? 0);
}

function decimal(value: unknown): number {
  return typeof value === "string" ? Number(value.replace(",", ".")) : Number(value ?? 0);
}

function useOffer(
  control: Control<OfferFormInput, unknown, OfferFormValues>,
  units: readonly OfferUnit[],
  promos: readonly Promo[],
  rules: OfferRulesData,
): { outcome: OfferOutcome | null; unit: OfferUnit | undefined; projectPromos: Promo[] } {
  const values = useWatch({ control });
  const unit = units.find((item) => item.id === values.unitId);
  const projectPromos = useMemo(
    () =>
      unit
        ? promos.filter((promo) => promo.projectId === null || promo.projectId === unit.projectId)
        : [],
    [promos, unit],
  );
  if (!unit) return { outcome: null, unit, projectPromos };
  const promo = projectPromos.find((item) => item.id === values.promoId);
  const outcome = calculateOffer(
    {
      method: values.method ?? "kpr",
      listPrice: unit.price,
      promo: promo
        ? { kind: promo.kind, amount: promo.amount, percent: promo.percent, endsOn: promo.endsOn }
        : null,
      downPayment: digits(values.downPayment),
      months: digits(values.months),
      kprTenorYears: digits(values.kprTenorYears),
      kprRatePercent: decimal(values.kprRatePercent),
    },
    rules,
    todayWib(),
  );
  return { outcome, unit, projectPromos };
}

function OfferPreview({ outcome }: { outcome: OfferOutcome | null }) {
  if (!outcome) return null;
  if (!outcome.ok) {
    return (
      <p className="rounded-lg bg-warning-50 p-3 text-xs text-warning-800 dark:bg-warning-950 dark:text-warning-200">
        {outcome.message}
      </p>
    );
  }
  const offer = outcome.value;
  const rows: [string, string][] = [
    ["Harga unit", formatRupiah(offer.listPrice)],
    ...(offer.discount > 0
      ? ([["Potongan promo", `- ${formatRupiah(offer.discount)}`]] satisfies [string, string][])
      : []),
    ["Harga akhir", formatRupiah(offer.finalPrice)],
    ...(offer.kprTenorYears !== null && offer.monthlyEstimate !== null
      ? ([
          ["Pinjaman KPR", formatRupiah(offer.loanAmount)],
          [
            `Perkiraan angsuran ${String(offer.kprTenorYears)} tahun`,
            `${formatRupiah(offer.monthlyEstimate)} per bulan`,
          ],
        ] satisfies [string, string][])
      : []),
    ["Berlaku sampai", formatDateWIB(offer.validUntil)],
  ];
  return (
    <section
      aria-label="Rincian simulasi"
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
      <ol aria-label="Rincian pembayaran" className="grid max-h-56 gap-1 overflow-y-auto text-xs">
        {offer.lines.map((line) => (
          <li
            key={line.label}
            className="flex justify-between gap-3 border-t border-(--line-strong) pt-1"
          >
            <span>
              {line.label}
              <span className="block text-[0.6875rem] text-muted-foreground">
                {line.dueDate ? formatDateWIB(line.dueDate) : "Setelah akad kredit"}
              </span>
            </span>
            <span className="tabular-nums">{formatRupiah(line.amount)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function OfferDialog({
  units,
  promos,
  rules,
  lead,
  leads,
  unitId,
  label,
}: {
  units: readonly OfferUnit[];
  promos: readonly Promo[];
  rules: OfferRulesData;
  lead?: { id: string; name: string };
  leads?: readonly { id: string; name: string }[];
  unitId?: string;
  label: string;
}) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const blank = (): OfferFormInput => ({
    leadId: lead?.id ?? "",
    unitId: unitId ?? "",
    method: "kpr",
    promoId: "",
    downPayment: "",
    months: "12",
    kprTenorYears: String(KPR_DEFAULTS.tenorYears),
    kprRatePercent: String(KPR_DEFAULTS.floatingRatePercent),
    note: "",
  });
  const form = useForm<OfferFormInput, unknown, OfferFormValues>({
    resolver: zodResolver(offerSchema),
    defaultValues: blank(),
  });
  const { outcome, unit, projectPromos } = useOffer(form.control, units, promos, rules);
  const method = useWatch({ control: form.control, name: "method" });
  const { execute, isExecuting, result, reset } = useAction(createOfferAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Penawaran tersimpan. PDF siap diunduh.");
      router.refresh();
    },
  });
  const errors = form.formState.errors;
  const fillDownPayment = (nextUnitId: string, nextPromoId: string) => {
    const target = units.find((item) => item.id === nextUnitId);
    if (!target) return;
    const promo = promos.find((item) => item.id === nextPromoId);
    const discount = promo
      ? promo.kind === "nominal"
        ? (promo.amount ?? 0)
        : Math.round((target.price * (promo.percent ?? 0)) / 100)
      : 0;
    form.setValue(
      "downPayment",
      String(minDownPayment(Math.max(target.price - discount, 0), rules.dpMinPercent)),
    );
  };
  const minimum =
    outcome?.ok === true ? minDownPayment(outcome.value.finalPrice, rules.dpMinPercent) : null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(blank());
          if (unitId) fillDownPayment(unitId, "");
          reset();
        }
        setOpen(next);
      }}
      title={label}
      description={`Booking fee ${formatRupiah(rules.bookingFee)}. Angka KPR adalah perkiraan, keputusan akhir di bank.`}
      icon={Calculator01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline" aria-label={label}>
          <Icon icon={Calculator01Icon} size={16} />
          Simulasi
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Simulasi dan penawaran"
        className="grid gap-4"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            if (outcome && !outcome.ok) {
              if (outcome.field) form.setError(outcome.field, { message: outcome.message });
              else form.setError("unitId", { message: outcome.message });
              return;
            }
            execute(values);
          })(event);
        }}
      >
        {leads && !lead ? (
          <Controller
            control={form.control}
            name="leadId"
            render={({ field, fieldState }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`${uid}-lead`}>Untuk lead</Label>
                <Select value={field.value || undefined} onValueChange={field.onChange}>
                  <SelectTrigger
                    id={`${uid}-lead`}
                    className="h-11 w-full rounded-md px-3"
                    aria-invalid={fieldState.error ? true : undefined}
                  >
                    <SelectValue placeholder="Pilih lead" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {leads.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="min-h-10">
                        {item.name}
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
        ) : null}
        {unitId ? null : (
          <Controller
            control={form.control}
            name="unitId"
            render={({ field, fieldState }) => (
              <div className="grid gap-1.5">
                <Label htmlFor={`${uid}-unit`}>Unit</Label>
                <Select
                  value={field.value || undefined}
                  onValueChange={(value) => {
                    field.onChange(value);
                    const target = units.find((item) => item.id === value);
                    const promoId = form.getValues("promoId");
                    const keep = promos.some(
                      (promo) =>
                        promo.id === promoId &&
                        (promo.projectId === null || promo.projectId === target?.projectId),
                    );
                    if (!keep) form.setValue("promoId", "");
                    fillDownPayment(value, keep && promoId ? promoId : "");
                  }}
                >
                  <SelectTrigger
                    id={`${uid}-unit`}
                    className="h-11 w-full rounded-md px-3"
                    aria-invalid={fieldState.error ? true : undefined}
                  >
                    <SelectValue placeholder="Pilih unit" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {units.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="min-h-10">
                        {`${item.code}, ${item.projectName}, ${formatRupiah(item.price)}`}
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
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="method"
            render={({ field }) => (
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={`${uid}-cara`}>Cara bayar</Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={`${uid}-cara`} className="h-11 w-full rounded-md px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {PAYMENT_METHODS.map((item) => (
                      <SelectItem key={item} value={item} className="min-h-10">
                        {PAYMENT_METHOD_LABEL[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          <Controller
            control={form.control}
            name="promoId"
            render={({ field }) => (
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={`${uid}-promo`}>Promo</Label>
                <Select
                  value={field.value || NO_PROMO}
                  disabled={!unit}
                  onValueChange={(value) => {
                    const next = value === NO_PROMO ? "" : value;
                    field.onChange(next);
                    fillDownPayment(form.getValues("unitId"), next);
                  }}
                >
                  <SelectTrigger id={`${uid}-promo`} className="h-11 w-full rounded-md px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value={NO_PROMO} className="min-h-10">
                      Tanpa promo
                    </SelectItem>
                    {projectPromos.map((promo) => (
                      <SelectItem key={promo.id} value={promo.id} className="min-h-10">
                        {promoLabel(promo)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
        </div>
        {method === "kpr" || method === "inhouse" ? (
          <TextField
            label="Uang muka (Rp)"
            inputMode="numeric"
            hint={
              minimum !== null
                ? `Minimal ${formatRupiah(minimum)}, sudah termasuk booking fee.`
                : `Minimal ${String(rules.dpMinPercent).replace(".", ",")}% dari harga.`
            }
            error={errors.downPayment?.message}
            {...form.register("downPayment")}
          />
        ) : null}
        {method === "cash_bertahap" || method === "inhouse" ? (
          <TextField
            label="Jumlah bulan"
            inputMode="numeric"
            hint={`Maksimal ${String(method === "inhouse" ? rules.maxInhouseMonths : rules.maxCashBertahapMonths)} bulan.`}
            error={errors.months?.message}
            {...form.register("months")}
          />
        ) : null}
        {method === "kpr" ? (
          <div className="grid gap-4 sm:grid-cols-2">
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
        ) : null}
        <OfferPreview outcome={outcome} />
        <div className="grid gap-1.5">
          <Label htmlFor={`${uid}-catatan`}>Catatan di penawaran (opsional)</Label>
          <Textarea
            id={`${uid}-catatan`}
            rows={2}
            maxLength={500}
            aria-invalid={errors.note ? true : undefined}
            {...form.register("note")}
          />
          {errors.note?.message ? (
            <p className="text-sm text-destructive">{errors.note.message}</p>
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
          saveLabel="Simpan penawaran"
          busyLabel="Menyimpan"
        />
      </form>
    </FormDialog>
  );
}

export function OfferPdfButton({ offer }: { offer: SalesOffer }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-busy={busy}
      aria-label={`Unduh PDF ${offer.number}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/offer-pdf")
          .then(({ downloadOfferPdf }) => downloadOfferPdf(offer))
          .catch(() => {
            toast.error("PDF penawaran gagal dibuat. Coba lagi.");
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
