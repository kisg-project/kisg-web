"use client";

import { useState } from "react";
import { Mortarboard01Icon, Note01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TRAINING_ATTENDANCE_LABEL,
  TRAINING_KIND_LABEL,
  TRAINING_REQUEST_STATUS_LABEL,
  TRAINING_RESULT_LABEL,
  TRAINING_STATUS_LABEL,
} from "@/config/trainings";
import { formatRupiah } from "@/lib/format";
import type { TrainingBoard, TrainingProgram, TrainingRequest } from "../types";
import {
  attendanceSummary,
  totalCost,
  trainingDates,
  trainingGroup,
  type TrainingGroup,
} from "../utils";
import {
  CancelTrainingRequestDialog,
  CloseTrainingDialog,
  TrainingCertificateDialog,
  TrainingParticipantsDialog,
  TrainingProgramDialog,
  TrainingRequestDialog,
  TrainingResultDialog,
} from "./training-dialogs";

const GROUPS: Record<TrainingGroup, string> = {
  akan_datang: "Akan datang",
  berjalan: "Berjalan",
  riwayat: "Riwayat",
};

const BERKAS_PATH = "/portal/akun/berkas";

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

function ProgramDetail({ program, board }: { program: TrainingProgram; board: TrainingBoard }) {
  const open = program.status === "terjadwal";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Facts
        rows={[
          ["Jenis", TRAINING_KIND_LABEL[program.kind]],
          ["Penyelenggara", program.organizer],
          ["Tanggal", trainingDates(program)],
          ["Tempat", program.location ?? "Belum diisi"],
          ["Biaya per orang", formatRupiah(program.costPerPerson)],
          ...(board.canManage
            ? ([["Total biaya", formatRupiah(totalCost(program))]] as const)
            : []),
          ["Sertifikat", program.certificateTypeName ?? "Tanpa jenis sertifikat"],
          ...(program.description ? ([["Keterangan", program.description]] as const) : []),
          ...(program.statusNote ? ([["Catatan penutupan", program.statusNote]] as const) : []),
        ]}
      />
      <section aria-label={`Peserta ${program.title}`} className="grid gap-2">
        <h3 className="text-sm font-semibold">Peserta</h3>
        {program.participants.length === 0 ? (
          <p className="text-[0.8125rem] text-muted-foreground">Belum ada peserta.</p>
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {program.participants.map((person) => {
              const self = person.userId === board.viewerId;
              const canUpload =
                program.status !== "dibatalkan" &&
                person.attendance === "hadir" &&
                !person.certificateDocumentId &&
                (board.canManage || self);
              return (
                <li
                  key={person.id}
                  aria-label={`Peserta ${person.fullName}`}
                  className="grid gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[0.8125rem] font-medium">{person.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          TRAINING_ATTENDANCE_LABEL[person.attendance],
                          person.result ? TRAINING_RESULT_LABEL[person.result] : null,
                          person.score === null ? null : `Nilai ${String(person.score)}`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      {person.note ? (
                        <p className="text-xs text-muted-foreground">{person.note}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {person.certificateDocumentId ? (
                        <Button asChild size="sm" variant="ghost">
                          <a
                            href={`${BERKAS_PATH}?dokumen=${person.certificateDocumentId}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Lihat sertifikat
                          </a>
                        </Button>
                      ) : null}
                      {canUpload ? (
                        <TrainingCertificateDialog participant={person} program={program} />
                      ) : null}
                      {board.canManage && open ? (
                        <TrainingResultDialog participant={person} />
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function ProgramList({
  board,
  today,
  focusId,
}: {
  board: TrainingBoard;
  today: string;
  focusId: string | null;
}) {
  const focused = board.programs.find((item) => item.id === focusId);
  const [group, setGroup] = useState<TrainingGroup>(
    focused ? trainingGroup(focused, today) : "akan_datang",
  );
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const scoped = board.programs.filter(
    (item) =>
      !needle ||
      item.title.toLowerCase().includes(needle) ||
      item.organizer.toLowerCase().includes(needle) ||
      item.participants.some((person) => person.fullName.toLowerCase().includes(needle)),
  );
  const visible = scoped.filter((item) => trainingGroup(item, today) === group);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari pelatihan atau peserta"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        {board.canManage ? <TrainingProgramDialog board={board} /> : null}
      </div>
      <div role="group" aria-label="Kelompok pelatihan" className="flex flex-wrap gap-2">
        {(Object.keys(GROUPS) as TrainingGroup[]).map((value) => (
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
              {scoped.filter((item) => trainingGroup(item, today) === value).length}
            </span>
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={`Tidak ada pelatihan ${GROUPS[group].toLowerCase()}.`}
          description={
            board.canManage
              ? "Tambahkan dari tombol Tambah pelatihan."
              : "Pelatihan yang Anda ikuti tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Daftar pelatihan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((program) => (
            <DetailCard
              key={program.id}
              itemLabel={`Pelatihan ${program.title}`}
              title={program.title}
              meta={`${trainingDates(program)}, ${attendanceSummary(program.participants)}`}
              defaultOpen={program.id === focusId}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={Mortarboard01Icon} size={20} />
                </span>
              }
              status={<Badge variant="outline">{TRAINING_STATUS_LABEL[program.status]}</Badge>}
              dialogTitle={program.title}
              dialogDescription={`${program.organizer}, ${trainingDates(program)}`}
              dialogIcon={Mortarboard01Icon}
              actions={
                board.canManage && program.status === "terjadwal" ? (
                  <>
                    <CloseTrainingDialog program={program} />
                    <TrainingParticipantsDialog board={board} program={program} />
                    <TrainingProgramDialog board={board} program={program} />
                  </>
                ) : undefined
              }
            >
              <ProgramDetail program={program} board={board} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TrainingRequestFacts({ request }: { request: TrainingRequest }) {
  return (
    <Facts
      rows={[
        ["Pengaju", request.fullName],
        ["Jenis", TRAINING_KIND_LABEL[request.kind]],
        ["Penyelenggara", request.organizer],
        ["Tanggal", trainingDates(request)],
        ["Tempat", request.location ?? "Belum diisi"],
        ["Biaya", formatRupiah(request.cost)],
        ["Alasan dan manfaat", request.reason],
        ...(request.decisionNote ? ([["Catatan keputusan", request.decisionNote]] as const) : []),
      ]}
    />
  );
}

function RequestList({ board }: { board: TrainingBoard }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex justify-end">
        <TrainingRequestDialog />
      </div>
      {board.requests.length === 0 ? (
        <EmptyState
          title="Belum ada pengajuan pelatihan."
          description="Ajukan pelatihan dari tombol Ajukan pelatihan."
        />
      ) : (
        <ul
          aria-label="Pengajuan pelatihan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {board.requests.map((request) => (
            <DetailCard
              key={request.id}
              itemLabel={`Pengajuan ${request.number}`}
              title={request.title}
              meta={`${request.number}, ${request.fullName}`}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={Note01Icon} size={20} />
                </span>
              }
              status={
                <Badge variant="outline">{TRAINING_REQUEST_STATUS_LABEL[request.status]}</Badge>
              }
              dialogTitle={`Pengajuan ${request.number}`}
              dialogDescription={TRAINING_REQUEST_STATUS_LABEL[request.status]}
              dialogIcon={Note01Icon}
              actions={
                request.status === "menunggu" && request.userId === board.viewerId ? (
                  <CancelTrainingRequestDialog request={request} />
                ) : undefined
              }
            >
              <TrainingRequestFacts request={request} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TrainingBoardView({
  board,
  today,
  focusId,
}: {
  board: TrainingBoard;
  today: string;
  focusId: string | null;
}) {
  const [view, setView] = useState<"pelatihan" | "pengajuan">("pelatihan");
  const waiting = board.requests.filter((item) => item.status === "menunggu").length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div role="group" aria-label="Tampilan pelatihan" className="flex flex-wrap gap-2">
        {(
          [
            ["pelatihan", "Pelatihan"],
            ["pengajuan", "Pengajuan"],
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
            {value === "pengajuan" && waiting > 0 ? (
              <span className="tabular-nums">{waiting}</span>
            ) : null}
          </Button>
        ))}
      </div>
      {view === "pelatihan" ? (
        <ProgramList board={board} today={today} focusId={focusId} />
      ) : (
        <RequestList board={board} />
      )}
    </div>
  );
}
