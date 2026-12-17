"use client";

import { useMemo, useState } from "react";
import { TaskDone01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CHECKLIST_KINDS,
  CHECKLIST_KIND_LABEL,
  CHECKLIST_STATUSES,
  CHECKLIST_STATUS_LABEL,
  EXIT_REASON_LABEL,
  OFFBOARDING_REASON_LABEL,
  type ChecklistKind,
  type ChecklistStatus,
} from "@/config/onboarding";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { Checklist, ChecklistBoard } from "../queries";
import {
  CancelChecklistDialog,
  ExitInterviewDialog,
  StartOffboardingDialog,
  TemplateDialog,
} from "./checklist-dialogs";
import { ChecklistTaskList } from "./task-list";

export function checklistMeta(checklist: Checklist): string {
  if (checklist.kind === "onboarding") {
    return checklist.baseDate ? `Masuk ${formatDateWIB(checklist.baseDate)}` : "Onboarding";
  }
  const reason = checklist.reason ? OFFBOARDING_REASON_LABEL[checklist.reason] : "";
  return checklist.baseDate
    ? `Hari terakhir ${formatDateWIB(checklist.baseDate)}${reason ? `, ${reason.toLowerCase()}` : ""}`
    : reason;
}

export function progressOf(checklist: Checklist): string {
  const done = checklist.tasks.filter((task) => task.doneAt !== null).length;
  return `${String(done)} dari ${String(checklist.tasks.length)} selesai`;
}

function ExitSummary({ checklist }: { checklist: Checklist }) {
  const exit = checklist.exitInterview;
  if (!exit) return <p className="text-sm text-muted-foreground">Belum diisi.</p>;
  const rows: [string, string][] = [
    ["Alasan utama", EXIT_REASON_LABEL[exit.reason]],
    ["Nilai", `${String(exit.rating)} dari 5`],
    ["Bersedia kembali", exit.wouldReturn ? "Ya" : "Tidak"],
    ...(exit.liked ? [["Yang disukai", exit.liked] as [string, string]] : []),
    ...(exit.improve ? [["Perlu diperbaiki", exit.improve] as [string, string]] : []),
    ...(exit.notes ? [["Catatan", exit.notes] as [string, string]] : []),
  ];
  return (
    <dl className="grid gap-1.5 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words whitespace-pre-line">{value}</dd>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        {exit.filledByName ? `${exit.filledByName}, ` : ""}
        {formatDateTimeWIB(exit.updatedAt)}
      </p>
    </dl>
  );
}

function ChecklistDetail({
  checklist,
  canManage,
  today,
}: {
  checklist: Checklist;
  canManage: boolean;
  today: string;
}) {
  return (
    <>
      {checklist.note ? <p className="text-sm whitespace-pre-line">{checklist.note}</p> : null}
      {checklist.status === "dibatalkan" && checklist.cancelNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Dibatalkan: {checklist.cancelNote}</p>
      ) : null}
      {checklist.deactivatedAt ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          Akun dinonaktifkan {formatDateTimeWIB(checklist.deactivatedAt)}.
        </p>
      ) : null}
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Tugas</h3>
        <ChecklistTaskList checklist={checklist} today={today} />
      </section>
      {checklist.kind === "offboarding" && canManage ? (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Exit interview</h3>
          <ExitSummary checklist={checklist} />
        </section>
      ) : null}
    </>
  );
}

export function ChecklistBoardView({
  board,
  today,
  focusId,
}: {
  board: ChecklistBoard;
  today: string;
  focusId: string | null;
}) {
  const focused = board.checklists.find((item) => item.id === focusId);
  const [kind, setKind] = useState<ChecklistKind>(focused?.kind ?? "onboarding");
  const [status, setStatus] = useState<ChecklistStatus>(focused?.status ?? "berjalan");
  const [query, setQuery] = useState("");
  const scoped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return board.checklists.filter(
      (item) => item.kind === kind && (!needle || item.name.toLowerCase().includes(needle)),
    );
  }, [board.checklists, kind, query]);
  const visible = scoped.filter((item) => item.status === status);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari karyawan"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        {board.canManage ? (
          <div className="flex flex-wrap gap-2">
            <TemplateDialog templates={board.templates} />
            <StartOffboardingDialog staff={board.staff} today={today} />
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <div role="group" aria-label="Jenis checklist" className="flex flex-wrap gap-2">
          {CHECKLIST_KINDS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={kind === value ? "default" : "outline"}
              aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
              }}
            >
              {CHECKLIST_KIND_LABEL[value]}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="Status checklist" className="flex flex-wrap gap-2">
          {CHECKLIST_STATUSES.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={status === value ? "default" : "outline"}
              aria-pressed={status === value}
              onClick={() => {
                setStatus(value);
              }}
            >
              {CHECKLIST_STATUS_LABEL[value]}
              <span className="tabular-nums">
                {scoped.filter((item) => item.status === value).length}
              </span>
            </Button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={`Tidak ada ${CHECKLIST_KIND_LABEL[kind].toLowerCase()} ${CHECKLIST_STATUS_LABEL[status].toLowerCase()}.`}
          description={
            kind === "onboarding"
              ? "Onboarding dibuat otomatis saat akun karyawan baru diundang."
              : "Mulai offboarding saat karyawan akan berhenti."
          }
        />
      ) : (
        <ul aria-label="Daftar checklist" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <DetailCard
              key={item.id}
              itemLabel={`${CHECKLIST_KIND_LABEL[item.kind]} ${item.name}`}
              title={item.name}
              meta={checklistMeta(item)}
              defaultOpen={item.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={TaskDone01Icon} size={20} />
                </span>
              }
              status={
                <Badge variant="outline">
                  {item.status === "berjalan"
                    ? progressOf(item)
                    : CHECKLIST_STATUS_LABEL[item.status]}
                </Badge>
              }
              dialogTitle={`${CHECKLIST_KIND_LABEL[item.kind]} ${item.name}`}
              dialogDescription={checklistMeta(item)}
              dialogIcon={TaskDone01Icon}
              actions={
                item.status === "berjalan" ? (
                  <>
                    {item.kind === "offboarding" && board.canManage ? (
                      <ExitInterviewDialog checklist={item} existing={item.exitInterview} />
                    ) : null}
                    {board.canManage ? <CancelChecklistDialog checklist={item} /> : null}
                  </>
                ) : null
              }
            >
              <ChecklistDetail checklist={item} canManage={board.canManage} today={today} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
