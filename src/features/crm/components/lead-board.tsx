"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { ArrowRight01Icon, Search01Icon, UserMultiple02Icon } from "@hugeicons/core-free-icons";
import { ExportButtons } from "@/components/shared/export-buttons";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { toast } from "@/components/shared/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LEAD_STAGE_LABEL,
  LEAD_STAGE_TONE,
  LEAD_STAGES,
  LEAD_TEMPERATURE_LABEL,
  LEAD_TEMPERATURES,
  type LeadStage,
  type LeadTemperature,
} from "@/config/crm";
import { formatPhoneDisplay, formatTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { exportLeadsAction } from "../actions";
import { LeadKanban } from "./lead-kanban";
import type { LeadSummary } from "../types";
import { leadsForView, matchesLead, matchesTemperature, slaState, type LeadView } from "../utils";

const TICK_MS = 30_000;

type TemperatureFilter = LeadTemperature | "semua" | "tanpa";
const TEMPERATURE_FILTERS: readonly TemperatureFilter[] = ["semua", ...LEAD_TEMPERATURES, "tanpa"];
const TEMPERATURE_FILTER_LABEL: Record<TemperatureFilter, string> = {
  semua: "Semua suhu",
  ...LEAD_TEMPERATURE_LABEL,
  tanpa: "Belum dinilai",
};

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, TICK_MS);
  return () => {
    window.clearInterval(timer);
  };
}

function useMinute(): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / TICK_MS) * TICK_MS,
    () => 0,
  );
}

export function StageBadge({ stage }: { stage: LeadStage }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
        LEAD_STAGE_TONE[stage],
      )}
    >
      {LEAD_STAGE_LABEL[stage]}
    </span>
  );
}

export function SlaChip({ lead }: { lead: LeadSummary }) {
  const now = useMinute();
  if (now === 0) return null;
  const state = slaState(lead, new Date(now));
  if (state.kind === "lewat") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-danger-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-danger-700">
        Lewat batas respons
      </span>
    );
  }
  if (state.kind === "berjalan") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-warning-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning-800 tabular-nums">
        Respons sebelum {formatTimeWIB(state.dueAt)}
      </span>
    );
  }
  return null;
}

function LeadStatus({ lead }: { lead: LeadSummary }) {
  const now = useMinute();
  const sla = now === 0 ? null : slaState(lead, new Date(now));
  return sla && (sla.kind === "lewat" || sla.kind === "berjalan") ? (
    <SlaChip lead={lead} />
  ) : (
    <StageBadge stage={lead.stage} />
  );
}

function LeadRow({ lead, showOwner }: { lead: LeadSummary; showOwner: boolean }) {
  const meta = [
    lead.temperature ? LEAD_TEMPERATURE_LABEL[lead.temperature] : null,
    formatPhoneDisplay(lead.phone),
    lead.projectName,
    showOwner ? (lead.ownerName ?? "Antrean manajer") : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <li aria-label={lead.fullName}>
      <Link
        href={`/portal/crm/${lead.id}`}
        className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-(--band-soft)"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.8125rem] font-semibold">{lead.fullName}</span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">{meta}</span>
        </span>
        <LeadStatus lead={lead} />
        <Icon
          icon={ArrowRight01Icon}
          size={16}
          className="arrow-nudge shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}
export function LeadBoard({
  leads,
  userId,
  manager,
}: {
  leads: readonly LeadSummary[];
  userId: string;
  manager: boolean;
}) {
  const tabs: { key: LeadView; label: string }[] = manager
    ? [
        { key: "antrean", label: "Antrean" },
        { key: "saya", label: "Lead saya" },
        { key: "semua", label: "Semua lead" },
      ]
    : [{ key: "saya", label: "Lead saya" }];
  const [view, setView] = useState<LeadView>(manager ? "antrean" : "saya");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<LeadStage | "semua">("semua");
  const [temperature, setTemperature] = useState<TemperatureFilter>("semua");
  const [layout, setLayout] = useState<"daftar" | "papan">("daftar");

  const filtered = (key: LeadView) =>
    leadsForView(leads, key, userId).filter(
      (lead) =>
        (stage === "semua" || lead.stage === stage) &&
        matchesTemperature(lead, temperature) &&
        matchesLead(lead, query),
    );
  const shown = filtered(view);
  const { executeAsync } = useAction(exportLeadsAction);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {tabs.length > 1 ? (
        <div
          role="group"
          aria-label="Kelompok lead"
          className="-mx-4 flex gap-1 overflow-x-auto border-b border-(--line-strong) px-4 lg:-mx-6 lg:px-6"
        >
          {tabs.map((item) => {
            const active = item.key === view;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setView(item.key);
                }}
                className={cn(
                  "relative -mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-xs font-medium",
                  active
                    ? "border-primary-700 text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[0.625rem] font-semibold tabular-nums",
                    active
                      ? "bg-(--band) text-foreground"
                      : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
                  )}
                >
                  {filtered(item.key).length}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Cari lead</span>
          <Icon
            icon={Search01Icon}
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            maxLength={100}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder="Cari nama, nomor HP, proyek, atau tag"
            className="h-10 w-full rounded-lg border border-(--line-strong) bg-card pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-600 sm:h-9 sm:text-xs"
          />
        </label>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <div
            role="group"
            aria-label="Tampilan lead"
            className="flex h-10 overflow-hidden rounded-lg border border-(--line-strong) sm:h-9"
          >
            {(["daftar", "papan"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={layout === item}
                onClick={() => {
                  setLayout(item);
                }}
                className={cn(
                  "px-3 text-xs font-semibold",
                  layout === item ? "bg-primary-700 text-white" : "bg-card text-muted-foreground",
                )}
              >
                {item === "daftar" ? "Daftar" : "Papan"}
              </button>
            ))}
          </div>
          <label htmlFor="filter-suhu" className="sr-only">
            Filter suhu
          </label>
          <Select
            value={temperature}
            onValueChange={(value) => {
              setTemperature(value as TemperatureFilter);
            }}
          >
            <SelectTrigger
              id="filter-suhu"
              className="h-10 min-w-0 flex-1 rounded-lg border-(--line-strong) bg-(--band-soft) px-3 text-xs sm:h-9 sm:w-40 sm:flex-none"
            >
              <SelectValue>{TEMPERATURE_FILTER_LABEL[temperature]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TEMPERATURE_FILTERS.map((item) => (
                <SelectItem key={item} value={item}>
                  {TEMPERATURE_FILTER_LABEL[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label htmlFor="filter-tahap" className="sr-only">
            Filter tahap
          </label>
          <Select
            value={stage}
            onValueChange={(value) => {
              setStage(value as LeadStage | "semua");
            }}
          >
            <SelectTrigger
              id="filter-tahap"
              className="h-10 min-w-0 flex-1 rounded-lg border-(--line-strong) bg-(--band-soft) px-3 text-xs sm:h-9 sm:w-48 sm:flex-none"
            >
              <SelectValue>
                {stage === "semua" ? "Semua tahap" : LEAD_STAGE_LABEL[stage]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua tahap</SelectItem>
              {LEAD_STAGES.map((item) => (
                <SelectItem key={item} value={item}>
                  {LEAD_STAGE_LABEL[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {shown.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground tabular-nums">{String(shown.length)} lead</p>
          <ExportButtons
            label="daftar lead"
            onExport={async (format) => {
              const result = await executeAsync({ format, view, query, stage, temperature });
              if (result.serverError) toast.error(result.serverError);
              return result.data;
            }}
          />
        </div>
      ) : null}

      {layout === "papan" && shown.length > 0 ? (
        <LeadKanban leads={shown} />
      ) : shown.length > 0 ? (
        <ul
          aria-label="Daftar lead"
          className="divide-y divide-(--line-strong) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          {shown.map((lead) => (
            <LeadRow key={lead.id} lead={lead} showOwner={manager} />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={UserMultiple02Icon}
          title={view === "antrean" ? "Antrean kosong" : "Belum ada lead"}
          description={
            query || stage !== "semua" || temperature !== "semua"
              ? "Tidak ada lead yang cocok dengan pencarian."
              : view === "antrean"
                ? "Lead yang belum punya marketing muncul di sini."
                : "Lead baru dari website, iklan, dan chat dibagikan ke sini."
          }
        />
      )}
    </div>
  );
}
