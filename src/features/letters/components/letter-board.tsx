"use client";

import { useState } from "react";
import { Mail01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LETTER_STATUS_LABEL, LETTER_SUBJECT_LABEL } from "@/config/letters";
import { formatDateWIB } from "@/lib/format";
import type { Letter, LetterBoard } from "../types";
import { LETTER_GROUP_LABEL, letterGroup, type LetterGroup } from "../utils";
import {
  CancelLetterDialog,
  LetterPdfButton,
  LetterRequestDialog,
  LetterTypeDialog,
  RejectLetterDialog,
  RemoveLetterTypeDialog,
  ReviewLetterDialog,
} from "./letter-dialogs";

function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className="grid gap-2.5 text-[0.8125rem] sm:grid-cols-2">
      {rows.map(([term, value]) => (
        <div key={term} className="grid gap-0.5">
          <dt className="text-[0.6875rem] font-medium text-muted-foreground">{term}</dt>
          <dd className="[overflow-wrap:anywhere] whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LetterFacts({ letter }: { letter: Letter }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Facts
        rows={[
          ["Karyawan", letter.nip ? `${letter.fullName}, ${letter.nip}` : letter.fullName],
          ["Keperluan", letter.purpose],
          ...(letter.destination ? ([["Tempat tugas", letter.destination]] as const) : []),
          ...(letter.taskStartsOn && letter.taskEndsOn
            ? ([
                [
                  "Tanggal tugas",
                  `${formatDateWIB(letter.taskStartsOn)} sampai ${formatDateWIB(letter.taskEndsOn)}`,
                ],
              ] as const)
            : []),
          ["Diminta oleh", letter.requesterName],
          ...(letter.issuedOn ? ([["Terbit", formatDateWIB(letter.issuedOn)]] as const) : []),
          ...(letter.reviewNote ? ([["Catatan HR", letter.reviewNote]] as const) : []),
          ...(letter.decisionNote
            ? ([["Catatan Direktur Utama", letter.decisionNote]] as const)
            : []),
        ]}
      />
      {letter.body ? (
        <section aria-label={`Isi ${letter.number}`} className="grid gap-2">
          <h3 className="text-sm font-semibold">Isi surat</h3>
          <p className="rounded-lg border border-(--line-strong) p-3 text-[0.8125rem] [overflow-wrap:anywhere] whitespace-pre-line">
            {letter.body}
          </p>
        </section>
      ) : null}
    </div>
  );
}

function LetterList({
  board,
  focusId,
  verifyBase,
}: {
  board: LetterBoard;
  focusId: string | null;
  verifyBase: string;
}) {
  const focused = board.letters.find((item) => item.id === focusId);
  const [group, setGroup] = useState<LetterGroup | "semua">(
    board.canManage ? (focused ? letterGroup(focused.status) : "periksa") : "semua",
  );
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const scoped = board.letters.filter(
    (item) =>
      !needle ||
      item.number.toLowerCase().includes(needle) ||
      item.fullName.toLowerCase().includes(needle) ||
      item.typeName.toLowerCase().includes(needle),
  );
  const visible = scoped.filter((item) => group === "semua" || letterGroup(item.status) === group);
  const canRequest = board.types.some((item) => item.selfService && item.subject !== "keluar");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari nomor, nama, atau jenis surat"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {canRequest ? <LetterRequestDialog board={board} forOthers={false} /> : null}
          {board.canManage ? <LetterRequestDialog board={board} forOthers /> : null}
        </div>
      </div>
      {board.canManage ? (
        <div role="group" aria-label="Kelompok surat" className="flex flex-wrap gap-2">
          {(Object.keys(LETTER_GROUP_LABEL) as LetterGroup[]).map((value) => (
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
              {LETTER_GROUP_LABEL[value]}
              <span className="tabular-nums">
                {scoped.filter((item) => letterGroup(item.status) === value).length}
              </span>
            </Button>
          ))}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title={board.canManage ? "Tidak ada surat di kelompok ini." : "Belum ada surat."}
          description={
            board.canManage
              ? "Permintaan surat dari karyawan tampil di sini."
              : "Minta surat dari tombol Minta surat."
          }
        />
      ) : (
        <ul
          aria-label="Daftar surat"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((letter) => {
            const reviewable =
              board.canManage &&
              (letter.status === "diajukan" || letter.status === "dikembalikan") &&
              letter.userId !== board.viewerId;
            const cancellable =
              letter.status === "diajukan" && letter.requestedBy === board.viewerId;
            const printable = letter.status === "terbit";
            return (
              <DetailCard
                key={letter.id}
                itemLabel={`Surat ${letter.number}`}
                title={letter.typeName}
                meta={`${letter.number}, ${letter.fullName}`}
                defaultOpen={letter.id === focusId}
                leading={
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                    <Icon icon={Mail01Icon} size={20} />
                  </span>
                }
                status={<Badge variant="outline">{LETTER_STATUS_LABEL[letter.status]}</Badge>}
                dialogTitle={`${letter.typeName} ${letter.number}`}
                dialogDescription={LETTER_STATUS_LABEL[letter.status]}
                dialogIcon={Mail01Icon}
                actions={
                  reviewable || cancellable || printable ? (
                    <>
                      {cancellable ? <CancelLetterDialog letter={letter} /> : null}
                      {reviewable ? <RejectLetterDialog letter={letter} /> : null}
                      {printable ? (
                        <LetterPdfButton letter={letter} verifyBase={verifyBase} />
                      ) : null}
                      {reviewable ? <ReviewLetterDialog letter={letter} /> : null}
                    </>
                  ) : undefined
                }
              >
                <LetterFacts letter={letter} />
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TemplateList({ board }: { board: LetterBoard }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex justify-end">
        <LetterTypeDialog />
      </div>
      {board.types.length === 0 ? (
        <EmptyState
          title="Belum ada jenis surat."
          description="Tambahkan dari tombol Tambah jenis surat."
        />
      ) : (
        <ul
          aria-label="Jenis surat"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {board.types.map((type) => (
            <li
              key={type.id}
              aria-label={`Jenis surat ${type.name}`}
              className="grid gap-3 app-card rounded-xl border border-(--line-strong) bg-card p-3"
            >
              <div className="min-w-0">
                <p className="text-[0.8125rem] font-semibold">{type.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    LETTER_SUBJECT_LABEL[type.subject],
                    type.selfService ? "Bisa diminta karyawan" : "Dibuat HR",
                    type.needsAssignment ? "Dengan tempat dan tanggal tugas" : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <RemoveLetterTypeDialog type={type} />
                <LetterTypeDialog type={type} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LetterBoardView({
  board,
  focusId,
  verifyBase,
}: {
  board: LetterBoard;
  focusId: string | null;
  verifyBase: string;
}) {
  const [view, setView] = useState<"surat" | "template">("surat");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {board.canEditTemplates ? (
        <div role="group" aria-label="Tampilan surat" className="flex flex-wrap gap-2">
          {(
            [
              ["surat", "Surat"],
              ["template", "Template"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={view === value ? "default" : "outline"}
              aria-pressed={view === value}
              onClick={() => {
                setView(value);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      {view === "surat" ? (
        <LetterList board={board} focusId={focusId} verifyBase={verifyBase} />
      ) : (
        <TemplateList board={board} />
      )}
    </div>
  );
}
