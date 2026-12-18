"use client";

import { useMemo, useState } from "react";
import { LegalDocument01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CONTRACT_STATUS_LABEL, type ContractStatus } from "@/config/contracts";
import { EMPLOYMENT_STATUS_LABEL } from "@/config/hr";
import { formatDateWIB } from "@/lib/format";
import type { Contract, ContractBoard } from "../queries";
import { contractEnded, contractMeta } from "../utils";
import { ContractDetail } from "./contract-detail";
import {
  CancelContractDialog,
  ContractFormDialog,
  ContractPdfButton,
  ContractTemplateDialog,
  SealContractDialog,
  SubmitContractButton,
} from "./contract-dialogs";

const GROUPS = {
  proses: {
    label: "Dalam proses",
    statuses: ["draf", "menunggu", "ditolak", "disetujui", "ditandatangani", "terjadwal"],
  },
  berlaku: { label: "Berlaku", statuses: ["berlaku"] },
  riwayat: { label: "Riwayat", statuses: ["diganti", "dibatalkan"] },
} as const satisfies Record<string, { label: string; statuses: readonly ContractStatus[] }>;
type Group = keyof typeof GROUPS;

function groupOf(status: ContractStatus): Group {
  if ((GROUPS.proses.statuses as readonly ContractStatus[]).includes(status)) return "proses";
  return status === "berlaku" ? "berlaku" : "riwayat";
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function ContractActions({
  contract,
  board,
  verifyBase,
}: {
  contract: Contract;
  board: ContractBoard;
  verifyBase: string;
}) {
  if (!board.canManage) return <ContractPdfButton contract={contract} verifyBase={verifyBase} />;
  const editable = contract.status === "draf" || contract.status === "ditolak";
  const cancellable = groupOf(contract.status) === "proses";
  return (
    <>
      {cancellable ? <CancelContractDialog contract={contract} /> : null}
      <ContractPdfButton contract={contract} verifyBase={verifyBase} />
      {editable ? <ContractFormDialog candidates={board.candidates} contract={contract} /> : null}
      {editable ? <SubmitContractButton contract={contract} /> : null}
      {contract.status === "ditandatangani" ? <SealContractDialog contract={contract} /> : null}
    </>
  );
}

export function ContractBoardView({
  board,
  today,
  focusId,
  focusUserId,
  verifyBase,
}: {
  board: ContractBoard;
  today: string;
  focusId: string | null;
  focusUserId: string | null;
  verifyBase: string;
}) {
  const focused = board.contracts.find((item) => item.id === focusId);
  const [group, setGroup] = useState<Group>(focused ? groupOf(focused.status) : "proses");
  const [query, setQuery] = useState(
    focusUserId ? (board.candidates.find((item) => item.userId === focusUserId)?.name ?? "") : "",
  );
  const needle = query.trim().toLowerCase();
  const scoped = useMemo(
    () =>
      board.contracts.filter(
        (item) =>
          !needle ||
          item.fullName.toLowerCase().includes(needle) ||
          item.number.toLowerCase().includes(needle),
      ),
    [board.contracts, needle],
  );
  const visible = scoped.filter((item) => groupOf(item.status) === group);
  const limit = addDays(today, board.reminderDays);
  const ending = board.candidates.filter(
    (person) =>
      !person.hasOpen &&
      person.endsOn !== null &&
      person.endsOn <= limit &&
      (!needle || person.name.toLowerCase().includes(needle)),
  );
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
        {board.canManage ? (
          <div className="flex flex-wrap gap-2">
            {board.canEditTemplates ? <ContractTemplateDialog templates={board.templates} /> : null}
            <ContractFormDialog candidates={board.candidates} />
          </div>
        ) : null}
      </div>
      {board.canManage && ending.length > 0 ? (
        <section
          aria-labelledby="kontrak-berakhir"
          className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5"
        >
          <h2 id="kontrak-berakhir" className="text-sm font-semibold">
            Segera berakhir
          </h2>
          <ul className="grid gap-2">
            {ending.map((person) => (
              <li
                key={person.userId}
                aria-label={`Berakhir ${person.name}`}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-medium">{person.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {EMPLOYMENT_STATUS_LABEL[person.status]}
                    {person.endsOn
                      ? `, ${person.endsOn < today ? "sudah berakhir" : "berakhir"} ${formatDateWIB(person.endsOn)}`
                      : ""}
                  </span>
                </span>
                <ContractFormDialog candidates={board.candidates} presetUserId={person.userId} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div role="group" aria-label="Kelompok kontrak" className="flex flex-wrap gap-2">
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
          title={`Tidak ada kontrak ${GROUPS[group].label.toLowerCase()}.`}
          description={
            board.canManage
              ? "Buat kontrak dari tombol Buat kontrak."
              : "Kontrak kerja yang dibuat HR tampil di sini."
          }
        />
      ) : (
        <ul aria-label="Daftar kontrak" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <DetailCard
              key={item.id}
              itemLabel={`Kontrak ${item.number} ${item.fullName}`}
              title={item.fullName}
              meta={contractMeta(item)}
              defaultOpen={item.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={LegalDocument01Icon} size={20} />
                </span>
              }
              status={
                <Badge variant="outline">
                  {contractEnded(item, today)
                    ? "Sudah berakhir"
                    : CONTRACT_STATUS_LABEL[item.status]}
                </Badge>
              }
              dialogTitle={`Kontrak ${item.number}`}
              dialogDescription={`${item.fullName}, ${CONTRACT_STATUS_LABEL[item.status].toLowerCase()}`}
              dialogIcon={LegalDocument01Icon}
              actions={<ContractActions contract={item} board={board} verifyBase={verifyBase} />}
            >
              <ContractDetail contract={item} showNotes={board.canManage} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}
