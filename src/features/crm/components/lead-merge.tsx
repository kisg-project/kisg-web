"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { GitMergeIcon, Search01Icon } from "@hugeicons/core-free-icons";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { LEAD_STAGE_LABEL, type LeadStage } from "@/config/crm";
import { formatPhoneDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { mergeLeadsAction } from "../actions";

export interface MergeCandidate {
  id: string;
  fullName: string;
  phone: string;
  stage: LeadStage;
  hint?: string;
}

export function MergeLeadDialog({
  leadId,
  leadName,
  suggestions,
  candidates,
}: {
  leadId: string;
  leadName: string;
  suggestions: readonly MergeCandidate[];
  candidates: readonly MergeCandidate[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const { execute, isExecuting, result, reset } = useAction(mergeLeadsAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Lead digabung.");
      router.refresh();
    },
  });
  const term = query.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  const suggested = new Set(suggestions.map((item) => item.id));
  const matches =
    term.length >= 2
      ? candidates
          .filter((item) => item.id !== leadId && !suggested.has(item.id))
          .filter(
            (item) =>
              item.fullName.toLowerCase().includes(term) ||
              (digits.length >= 4 && item.phone.replace(/\D/g, "").includes(digits)),
          )
          .slice(0, 8)
      : [];
  const options = [...suggestions, ...matches];
  const chosen = options.find((item) => item.id === selected);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setQuery("");
          setSelected(null);
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Gabungkan lead duplikat"
      description={`Aktivitas, janji temu, dan tugas lead yang dipilih pindah ke ${leadName}.`}
      icon={GitMergeIcon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={GitMergeIcon} size={16} />
          Gabungkan duplikat
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Gabungkan lead"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected) {
            setProblem("Pilih lead yang akan digabung.");
            return;
          }
          execute({ primaryId: leadId, duplicateId: selected });
        }}
      >
        <label className="relative">
          <span className="sr-only">Cari lead lain</span>
          <Icon
            icon={Search01Icon}
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder="Cari nama atau nomor HP"
            className="h-11 w-full rounded-md border border-(--line-strong) bg-card pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          />
        </label>
        {options.length > 0 ? (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">
              {suggestions.length > 0 && term.length < 2 ? "Kemungkinan duplikat" : "Pilih lead"}
            </legend>
            {options.map((item) => (
              <label
                key={item.id}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-lg border border-(--line-strong) p-2.5 text-xs",
                  selected === item.id && "border-primary-600 bg-primary-50 dark:bg-primary-950",
                )}
              >
                <input
                  type="radio"
                  name="lead-duplikat"
                  value={item.id}
                  checked={selected === item.id}
                  onChange={() => {
                    setSelected(item.id);
                    setProblem(undefined);
                  }}
                  className="mt-0.5 size-4 accent-primary-700"
                />
                <span className="grid gap-0.5">
                  <span className="text-[0.8125rem] font-semibold">{item.fullName}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatPhoneDisplay(item.phone)}, {LEAD_STAGE_LABEL[item.stage]}
                    {item.hint ? `, ${item.hint}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="text-xs text-muted-foreground">
            {term.length >= 2
              ? "Tidak ada lead yang cocok."
              : "Ketik minimal 2 huruf untuk mencari."}
          </p>
        )}
        {chosen ? (
          <p className="rounded-lg bg-danger-50 px-3 py-2 text-xs text-danger-800 dark:bg-danger-950 dark:text-danger-200">
            {chosen.fullName} tidak tampil lagi di daftar lead. Penggabungan tidak bisa dibatalkan.
          </p>
        ) : null}
        {(problem ?? result.serverError) ? (
          <p role="alert" className="text-sm text-destructive">
            {problem ?? result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          tone="danger"
          saveLabel="Gabungkan lead"
          busyLabel="Menggabungkan"
        />
      </form>
    </FormDialog>
  );
}
