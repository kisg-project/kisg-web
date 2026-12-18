"use client";

import { useMemo, useState } from "react";
import { UserSwitchIcon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CHANGE_STATUS_LABEL, type ChangeStatus } from "@/config/employment-changes";
import type { ChangeBoard } from "../queries";
import type { EmploymentChange } from "../types";
import { changeMeta } from "../utils";
import { ChangeDetail } from "./change-detail";
import {
  CancelChangeDialog,
  ChangeFormDialog,
  ChangePdfButton,
  SubmitChangeButton,
} from "./change-dialogs";

const GROUPS = {
  proses: { label: "Dalam proses", statuses: ["draf", "menunggu", "ditolak"] },
  terjadwal: { label: "Terjadwal", statuses: ["terjadwal"] },
  riwayat: { label: "Riwayat", statuses: ["berlaku", "dibatalkan"] },
} as const satisfies Record<string, { label: string; statuses: readonly ChangeStatus[] }>;
type Group = keyof typeof GROUPS;

function groupOf(status: ChangeStatus): Group {
  if ((GROUPS.proses.statuses as readonly ChangeStatus[]).includes(status)) return "proses";
  return status === "terjadwal" ? "terjadwal" : "riwayat";
}

function ChangeActions({
  change,
  board,
  today,
  verifyBase,
}: {
  change: EmploymentChange;
  board: ChangeBoard;
  today: string;
  verifyBase: string;
}) {
  const pdf = <ChangePdfButton change={change} verifyBase={verifyBase} />;
  if (!board.canManage) return pdf;
  const editable = change.status === "draf" || change.status === "ditolak";
  const cancellable = change.status !== "berlaku" && change.status !== "dibatalkan";
  return (
    <>
      {cancellable ? <CancelChangeDialog change={change} /> : null}
      {pdf}
      {editable ? <ChangeFormDialog board={board} change={change} today={today} /> : null}
      {editable ? <SubmitChangeButton change={change} /> : null}
    </>
  );
}

export function ChangeBoardView({
  board,
  today,
  focusId,
  focusUserId,
  verifyBase,
}: {
  board: ChangeBoard;
  today: string;
  focusId: string | null;
  focusUserId: string | null;
  verifyBase: string;
}) {
  const focused = board.changes.find((item) => item.id === focusId);
  const [group, setGroup] = useState<Group>(focused ? groupOf(focused.status) : "proses");
  const [query, setQuery] = useState(
    focusUserId
      ? (board.candidates.find((item) => item.userId === focusUserId)?.name ??
          board.changes.find((item) => item.userId === focusUserId)?.fullName ??
          "")
      : "",
  );
  const needle = query.trim().toLowerCase();
  const scoped = useMemo(
    () =>
      board.changes.filter(
        (item) =>
          !needle ||
          item.fullName.toLowerCase().includes(needle) ||
          item.number.toLowerCase().includes(needle),
      ),
    [board.changes, needle],
  );
  const visible = scoped.filter((item) => groupOf(item.status) === group);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari karyawan atau nomor"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        {board.canManage ? <ChangeFormDialog board={board} today={today} /> : null}
      </div>
      <div role="group" aria-label="Kelompok mutasi" className="flex flex-wrap gap-2">
        {(Object.keys(GROUPS) as Group[]).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={group === value ? "default" : "outline"}
            aria-pressed={group === value}
            onClick={() => {
              setGroup(value);
            }}
          >
            {GROUPS[value].label}
            <span className="tabular-nums">
              {scoped.filter((item) => groupOf(item.status) === value).length}
            </span>
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={`Tidak ada mutasi ${GROUPS[group].label.toLowerCase()}.`}
          description={
            board.canManage
              ? "Ajukan mutasi, promosi, atau penyesuaian gaji dari tombol Buat pengajuan."
              : "Mutasi dan promosi yang diajukan HR tampil di sini."
          }
        />
      ) : (
        <ul aria-label="Daftar mutasi" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <DetailCard
              key={item.id}
              itemLabel={`Mutasi ${item.number} ${item.fullName}`}
              title={item.fullName}
              meta={changeMeta(item)}
              defaultOpen={item.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={UserSwitchIcon} size={20} />
                </span>
              }
              status={<Badge variant="outline">{CHANGE_STATUS_LABEL[item.status]}</Badge>}
              dialogTitle={`Mutasi ${item.number}`}
              dialogDescription={`${item.fullName}, ${CHANGE_STATUS_LABEL[item.status].toLowerCase()}`}
              dialogIcon={UserSwitchIcon}
              actions={
                <ChangeActions change={item} board={board} today={today} verifyBase={verifyBase} />
              }
            >
              <ChangeDetail change={item} showNotes={board.canManage} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
