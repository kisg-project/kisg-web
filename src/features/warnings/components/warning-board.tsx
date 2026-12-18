"use client";

import { useMemo, useState } from "react";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WarningBoard, WarningLetter } from "../types";
import { isActiveWarning, isOpenWarning, warningMeta, warningStatusLabel } from "../utils";
import { WarningDetail } from "./warning-detail";
import {
  CancelWarningDialog,
  RefuseWarningDialog,
  RevokeWarningDialog,
  SubmitWarningButton,
  WarningFormDialog,
  WarningPdfButton,
} from "./warning-dialogs";

const GROUPS = {
  proses: "Dalam proses",
  aktif: "Aktif",
  riwayat: "Riwayat",
} as const;
type Group = keyof typeof GROUPS;

function groupOf(letter: WarningLetter, today: string): Group {
  if (isOpenWarning(letter.status)) return "proses";
  return isActiveWarning(letter, today) ? "aktif" : "riwayat";
}

function WarningActions({
  letter,
  board,
  today,
  verifyBase,
}: {
  letter: WarningLetter;
  board: WarningBoard;
  today: string;
  verifyBase: string;
}) {
  const pdf = <WarningPdfButton letter={letter} verifyBase={verifyBase} />;
  const owns = board.isHr || letter.createdBy === board.viewerId;
  const editable = owns && (letter.status === "draf" || letter.status === "ditolak");
  const cancellable = owns && isOpenWarning(letter.status);
  const issued = board.isHr && letter.status === "terbit";
  return (
    <>
      {cancellable ? <CancelWarningDialog letter={letter} /> : null}
      {issued ? <RevokeWarningDialog letter={letter} /> : null}
      {issued && !letter.acknowledgedAt && !letter.refusedAt ? (
        <RefuseWarningDialog letter={letter} />
      ) : null}
      {pdf}
      {editable ? <WarningFormDialog board={board} letter={letter} today={today} /> : null}
      {editable ? <SubmitWarningButton letter={letter} /> : null}
    </>
  );
}

export function WarningBoardView({
  board,
  today,
  focusId,
  focusUserId,
  verifyBase,
}: {
  board: WarningBoard;
  today: string;
  focusId: string | null;
  focusUserId: string | null;
  verifyBase: string;
}) {
  const focused = board.letters.find((item) => item.id === focusId);
  const [group, setGroup] = useState<Group>(focused ? groupOf(focused, today) : "proses");
  const [query, setQuery] = useState(
    focusUserId
      ? (board.candidates.find((item) => item.userId === focusUserId)?.name ??
          board.letters.find((item) => item.userId === focusUserId)?.fullName ??
          "")
      : "",
  );
  const needle = query.trim().toLowerCase();
  const scoped = useMemo(
    () =>
      board.letters.filter(
        (item) =>
          !needle ||
          item.fullName.toLowerCase().includes(needle) ||
          item.number.toLowerCase().includes(needle),
      ),
    [board.letters, needle],
  );
  const visible = scoped.filter((item) => groupOf(item, today) === group);
  const canCreate = board.candidates.length > 0;
  const lastWarnings = board.candidates.filter((item) => item.activeLevel === "sp3").length;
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
        {canCreate ? <WarningFormDialog board={board} today={today} /> : null}
      </div>
      {lastWarnings > 0 ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-[0.8125rem] text-danger-800 dark:border-danger-900 dark:bg-danger-950 dark:text-danger-200"
        >
          <Icon icon={Alert02Icon} size={18} />
          {lastWarnings} karyawan sedang memegang SP3 aktif.
        </p>
      ) : null}
      <div role="group" aria-label="Kelompok surat peringatan" className="flex flex-wrap gap-2">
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
            {GROUPS[value]}
            <span className="tabular-nums">
              {scoped.filter((item) => groupOf(item, today) === value).length}
            </span>
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={`Tidak ada surat peringatan ${GROUPS[group].toLowerCase()}.`}
          description={
            canCreate
              ? "Buat surat peringatan dari tombol Buat SP."
              : "Surat peringatan untuk anggota tim Anda tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Daftar surat peringatan"
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((item) => (
            <DetailCard
              key={item.id}
              itemLabel={`Surat peringatan ${item.number} ${item.fullName}`}
              title={item.fullName}
              meta={warningMeta(item)}
              defaultOpen={item.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={Alert02Icon} size={20} />
                </span>
              }
              status={<Badge variant="outline">{warningStatusLabel(item, today)}</Badge>}
              dialogTitle={`Surat peringatan ${item.number}`}
              dialogDescription={`${item.fullName}, ${warningStatusLabel(item, today).toLowerCase()}`}
              dialogIcon={Alert02Icon}
              actions={
                <WarningActions letter={item} board={board} today={today} verifyBase={verifyBase} />
              }
            >
              <WarningDetail letter={item} today={today} showInternal={board.isHr} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
