"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "@/components/shared/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LEAD_STAGE_LABEL, LEAD_STAGES, LEAD_STAGE_TONE, type LeadStage } from "@/config/crm";
import { formatPhoneDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { changeStageAction } from "../actions";
import type { LeadSummary } from "../types";

const BOARD_STAGES = LEAD_STAGES.filter((stage) => stage !== "batal");

export function LeadKanban({ leads }: { leads: readonly LeadSummary[] }) {
  const router = useRouter();
  const [moved, setMoved] = useState<Record<string, LeadStage>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<LeadStage | null>(null);
  const { execute, isPending } = useAction(changeStageAction, {
    onSuccess() {
      toast.success("Tahap lead diperbarui.");
      router.refresh();
    },
    onError({ error, input }) {
      setMoved((current) =>
        Object.fromEntries(Object.entries(current).filter(([id]) => id !== input.leadId)),
      );
      toast.error(error.serverError ?? "Tahap gagal diubah. Coba lagi.");
    },
  });
  const stageOf = (lead: LeadSummary) => moved[lead.id] ?? lead.stage;
  const move = (lead: LeadSummary, stage: LeadStage) => {
    if (stageOf(lead) === stage || isPending) return;
    setMoved((current) => ({ ...current, [lead.id]: stage }));
    execute({ leadId: lead.id, stage });
  };
  const byId = new Map(leads.map((lead) => [lead.id, lead]));
  const active = leads.filter((lead) => stageOf(lead) !== "batal");

  return (
    <div
      role="region"
      aria-label="Papan tahap lead"
      tabIndex={0}
      className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:-mx-6 lg:px-6"
    >
      {BOARD_STAGES.map((stage) => {
        const items = active.filter((lead) => stageOf(lead) === stage);
        return (
          <section
            key={stage}
            aria-label={`Tahap ${LEAD_STAGE_LABEL[stage]}`}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(stage);
            }}
            onDragLeave={() => {
              setOver((current) => (current === stage ? null : current));
            }}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              const lead = byId.get(event.dataTransfer.getData("text/plain"));
              if (lead) move(lead, stage);
            }}
            className={cn(
              "flex w-64 shrink-0 snap-start flex-col gap-2 rounded-xl border border-(--line-strong) bg-(--band-soft) p-2 transition-colors",
              over === stage && "border-primary-600 bg-primary-50 dark:bg-primary-950",
            )}
          >
            <header className="flex items-center justify-between gap-2 px-1 pt-1">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                  LEAD_STAGE_TONE[stage],
                )}
              >
                {LEAD_STAGE_LABEL[stage]}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">{items.length}</span>
            </header>
            <ul className="grid gap-2" aria-label={`Lead tahap ${LEAD_STAGE_LABEL[stage]}`}>
              {items.map((lead) => (
                <li
                  key={lead.id}
                  aria-label={lead.fullName}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", lead.id);
                    event.dataTransfer.effectAllowed = "move";
                    setDragging(lead.id);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  className={cn(
                    "grid gap-2 rounded-lg border border-(--line-strong) bg-card p-2.5 lg:cursor-grab",
                    dragging === lead.id && "opacity-60",
                  )}
                >
                  <Link
                    href={`/portal/crm/${lead.id}`}
                    className="grid gap-0.5 text-xs hover:underline"
                    draggable={false}
                  >
                    <span className="truncate text-[0.8125rem] font-semibold">{lead.fullName}</span>
                    <span className="truncate text-muted-foreground tabular-nums">
                      {formatPhoneDisplay(lead.phone)}
                      {lead.projectName ? `, ${lead.projectName}` : ""}
                    </span>
                  </Link>
                  <Select
                    value={stageOf(lead)}
                    onValueChange={(value) => {
                      move(lead, value as LeadStage);
                    }}
                  >
                    <SelectTrigger
                      aria-label={`Pindah tahap ${lead.fullName}`}
                      className="h-9 w-full rounded-md border-(--line-strong) px-2.5 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {BOARD_STAGES.map((item) => (
                        <SelectItem key={item} value={item} className="min-h-10 text-xs">
                          {LEAD_STAGE_LABEL[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
            {items.length === 0 ? (
              <p className="px-1 pb-2 text-[0.6875rem] text-muted-foreground">
                Seret kartu ke sini.
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
