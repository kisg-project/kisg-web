"use client";

import { useState } from "react";
import {
  Clock01Icon,
  Money03Icon,
  TaskDone01Icon,
  WorkHistoryIcon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  OVERTIME_DAY_KIND_LABEL,
  OVERTIME_ROUND_LABEL,
  OVERTIME_STATUS_LABEL,
  OVERTIME_WAGE_DIVISOR,
} from "@/config/overtime";
import { formatDateTimeWIB, formatRupiah } from "@/lib/format";
import type { OvertimeBoard, OvertimeRequest } from "../types";
import {
  OVERTIME_GROUP_LABEL,
  canCancelOvertime,
  canEditOvertime,
  hoursLabel,
  minutesLabel,
  overtimeCancelNeedsNote,
  overtimeGroup,
  overtimeTimes,
  type OvertimeGroup,
} from "../utils";
import {
  CancelOvertimeDialog,
  OvertimeRequestDialog,
  OvertimeSettingsDialog,
} from "./overtime-dialogs";

type View = "pengajuan" | "rekap" | "aturan";

const VIEW_LABEL: Record<View, string> = {
  pengajuan: "Pengajuan",
  rekap: "Rekap bulan ini",
  aturan: "Aturan",
};

function realization(item: OvertimeRequest, today: string): string | null {
  if (item.actualMinutes === null || item.status !== "disetujui" || item.workDate > today)
    return null;
  return item.actualMinutes > 0
    ? `${minutesLabel(item.actualMinutes)} dari absensi`
    : "Belum ada jam pulang di absensi";
}

export function OvertimeFacts({ item, today }: { item: OvertimeRequest; today: string }) {
  const actual = realization(item, today);
  const paid = item.status === "disetujui" && item.paidMinutes !== null && actual !== null;
  return (
    <DetailRows
      rows={[
        ["Karyawan", item.nip ? `${item.fullName}, ${item.nip}` : item.fullName],
        ["Waktu", overtimeTimes(item)],
        ["Rencana", minutesLabel(item.minutes)],
        ["Jenis hari", OVERTIME_DAY_KIND_LABEL[item.dayKind]],
        ["Pekerjaan", item.reason],
        ...(actual ? ([["Realisasi", actual]] as const) : []),
        ...(paid && item.paidMinutes !== null && item.weightedHours !== null
          ? ([
              [
                "Dibayar",
                `${minutesLabel(item.paidMinutes)}, setara ${hoursLabel(item.weightedHours)}`,
              ],
            ] as const)
          : []),
        ...(paid && item.hourlyWage !== null
          ? ([["Upah per jam", formatRupiah(item.hourlyWage)]] as const)
          : []),
        ...(paid && item.amount !== null
          ? ([["Upah lembur", formatRupiah(item.amount)]] as const)
          : []),
        ...(item.requestedBy !== item.userId
          ? ([["Diajukan oleh", item.requesterName]] as const)
          : []),
        ...(item.waitingFor ? ([["Menunggu", item.waitingFor]] as const) : []),
        ...(item.decidedAt ? ([["Diputuskan", formatDateTimeWIB(item.decidedAt)]] as const) : []),
        ...(item.decisionNote ? ([["Catatan penyetuju", item.decisionNote]] as const) : []),
        ...(item.cancelledAt
          ? ([["Dibatalkan", formatDateTimeWIB(item.cancelledAt)]] as const)
          : []),
        ...(item.cancelNote ? ([["Alasan batal", item.cancelNote]] as const) : []),
      ]}
    />
  );
}

const inMonth = (item: OvertimeRequest, today: string) =>
  item.status === "disetujui" && item.workDate.slice(0, 7) === today.slice(0, 7);

function MyStrip({ board }: { board: OvertimeBoard }) {
  if (!board.canRequest) return null;
  const mine = board.requests.filter((item) => item.userId === board.viewerId);
  const month = mine.filter((item) => inMonth(item, board.today));
  const paid = month.reduce((sum, item) => sum + (item.paidMinutes ?? 0), 0);
  const amounts = month.map((item) => item.amount).filter((value) => value !== null);
  return (
    <StatStrip columns={3} aria-label="Lembur saya" role="group">
      <StatCard
        icon={TaskDone01Icon}
        tone="violet"
        label="Dibayar bulan ini"
        value={minutesLabel(paid)}
      />
      <StatCard
        icon={Clock01Icon}
        tone="amber"
        label="Menunggu persetujuan"
        value={String(mine.filter((item) => item.status === "menunggu").length)}
      />
      <StatCard
        icon={Money03Icon}
        tone="green"
        label="Upah lembur bulan ini"
        value={amounts.length > 0 ? formatRupiah(amounts.reduce((a, b) => a + b, 0)) : "-"}
        {...(amounts.length === 0 && month.length > 0 ? { hint: "Menunggu kontrak kerja" } : {})}
      />
    </StatStrip>
  );
}

function RequestList({ board, focusId }: { board: OvertimeBoard; focusId: string | null }) {
  const seesOthers = board.requests.some((item) => item.userId !== board.viewerId);
  const focused = board.requests.find((item) => item.id === focusId);
  const [group, setGroup] = useState<OvertimeGroup | "semua">(
    focused ? overtimeGroup(focused.status) : seesOthers ? "menunggu" : "semua",
  );
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const viewer = {
    id: board.viewerId,
    canManage: board.canManage,
    teamIds: new Set(board.team.map((entry) => entry.userId)),
    now: board.now,
  };
  const scoped = board.requests.filter(
    (item) =>
      !needle ||
      item.number.toLowerCase().includes(needle) ||
      item.fullName.toLowerCase().includes(needle),
  );
  const visible = scoped.filter(
    (item) => group === "semua" || overtimeGroup(item.status) === group,
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari nomor atau nama"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {board.team.length > 0 ? <OvertimeRequestDialog board={board} forOthers /> : null}
          {board.canRequest ? <OvertimeRequestDialog board={board} forOthers={false} /> : null}
        </div>
      </div>
      {seesOthers ? (
        <div role="group" aria-label="Kelompok pengajuan" className="flex flex-wrap gap-2">
          {(["semua", ...Object.keys(OVERTIME_GROUP_LABEL)] as (OvertimeGroup | "semua")[]).map(
            (value) => (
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
                {value === "semua" ? "Semua" : OVERTIME_GROUP_LABEL[value]}
                <span className="tabular-nums">
                  {value === "semua"
                    ? scoped.length
                    : scoped.filter((item) => overtimeGroup(item.status) === value).length}
                </span>
              </Button>
            ),
          )}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title={
            seesOthers ? "Tidak ada pengajuan di kelompok ini." : "Belum ada pengajuan lembur."
          }
          description={
            board.canRequest
              ? "Ajukan lembur dari tombol Ajukan lembur."
              : "Pengajuan lembur karyawan tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Daftar pengajuan lembur"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((item) => {
            const editable = canEditOvertime(item, viewer);
            const cancellable = canCancelOvertime(item, viewer);
            return (
              <DetailCard
                key={item.id}
                itemLabel={`Lembur ${item.number}`}
                title={item.userId === board.viewerId ? "Lembur" : item.fullName}
                meta={`${overtimeTimes(item)}, ${minutesLabel(item.minutes)}`}
                defaultOpen={item.id === focusId}
                leading={
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                    <Icon icon={WorkHistoryIcon} size={20} />
                  </span>
                }
                status={<Badge variant="outline">{OVERTIME_STATUS_LABEL[item.status]}</Badge>}
                dialogTitle={`Lembur ${item.number}`}
                dialogDescription={OVERTIME_STATUS_LABEL[item.status]}
                dialogIcon={WorkHistoryIcon}
                actions={
                  editable || cancellable ? (
                    <>
                      {cancellable ? (
                        <CancelOvertimeDialog
                          item={item}
                          needsNote={overtimeCancelNeedsNote(item, viewer)}
                        />
                      ) : null}
                      {editable ? (
                        <OvertimeRequestDialog board={board} forOthers={false} item={item} />
                      ) : null}
                    </>
                  ) : undefined
                }
              >
                <OvertimeFacts item={item} today={board.today} />
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface Recap {
  userId: string;
  fullName: string;
  count: number;
  paid: number;
  weighted: number;
  amount: number | null;
}

function Summary({ board }: { board: OvertimeBoard }) {
  const recaps = new Map<string, Recap>();
  for (const item of board.requests.filter((entry) => inMonth(entry, board.today))) {
    const recap = recaps.get(item.userId) ?? {
      userId: item.userId,
      fullName: item.fullName,
      count: 0,
      paid: 0,
      weighted: 0,
      amount: null,
    };
    recap.count += 1;
    recap.paid += item.paidMinutes ?? 0;
    recap.weighted += item.weightedHours ?? 0;
    if (item.amount !== null) recap.amount = (recap.amount ?? 0) + item.amount;
    recaps.set(item.userId, recap);
  }
  const rows = [...recaps.values()].toSorted((a, b) => a.fullName.localeCompare(b.fullName, "id"));
  const total = rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatStrip columns={3} aria-label="Ringkasan lembur bulan ini" role="group">
        <StatCard
          icon={WorkHistoryIcon}
          tone="violet"
          label="Karyawan lembur"
          value={String(rows.length)}
        />
        <StatCard
          icon={TaskDone01Icon}
          tone="green"
          label="Jam dibayar"
          value={minutesLabel(rows.reduce((sum, row) => sum + row.paid, 0))}
        />
        {board.seesWages ? (
          <StatCard
            icon={Money03Icon}
            tone="amber"
            label="Upah lembur"
            value={formatRupiah(total)}
          />
        ) : (
          <StatCard
            icon={Clock01Icon}
            tone="amber"
            label="Menunggu persetujuan"
            value={String(board.requests.filter((item) => item.status === "menunggu").length)}
          />
        )}
      </StatStrip>
      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada lembur disetujui bulan ini."
          description="Lembur yang disetujui tampil di sini."
        />
      ) : (
        <ul
          aria-label="Rekap lembur per karyawan"
          className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          {rows.map((row) => (
            <li
              key={row.userId}
              aria-label={`Rekap ${row.fullName}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span className="grid min-w-0 gap-0.5 text-xs">
                <span className="text-[0.8125rem] font-semibold">{row.fullName}</span>
                <span className="text-muted-foreground">
                  {`${String(row.count)} kali, dibayar ${minutesLabel(row.paid)}, setara ${hoursLabel(row.weighted)}`}
                </span>
              </span>
              {board.seesWages ? (
                <span className="text-xs font-medium tabular-nums">
                  {row.amount === null ? "Tanpa kontrak" : formatRupiah(row.amount)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Rules({ board }: { board: OvertimeBoard }) {
  const { settings } = board;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section
        aria-label="Aturan lembur"
        className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5 sm:flex sm:items-start sm:justify-between"
      >
        <DetailRows
          rows={[
            ["Hari kerja", `Paling lama ${minutesLabel(settings.workdayMaxMinutes)} sehari`],
            ["Seminggu", `Paling lama ${minutesLabel(settings.weeklyMaxMinutes)} di hari kerja`],
            ["Hari libur", `Paling lama ${minutesLabel(settings.restDayMaxMinutes)} sehari`],
            ["Pembulatan", OVERTIME_ROUND_LABEL[settings.roundMinutes]],
            [
              "Pengajuan",
              settings.requestBefore
                ? "Sebelum jam mulai, atasan atau HR bisa mengajukan setelahnya"
                : "Boleh setelah lembur",
            ],
            [
              "Upah per jam",
              `1/${String(OVERTIME_WAGE_DIVISOR)} dari gaji pokok dan tunjangan tetap di kontrak kerja`,
            ],
            ["Pengali hari kerja", "Jam pertama 1,5 kali, jam berikutnya 2 kali"],
            [
              "Pengali hari libur",
              "6 hari kerja: jam 1 sampai 7 2 kali, jam 8 3 kali, jam 9 dan seterusnya 4 kali. 5 hari kerja: jam 1 sampai 8 2 kali, jam 9 3 kali, jam 10 dan seterusnya 4 kali",
            ],
          ]}
        />
        {board.canEditRules ? <OvertimeSettingsDialog settings={settings} /> : null}
      </section>
    </div>
  );
}

export function OvertimeBoardView({
  board,
  focusId,
}: {
  board: OvertimeBoard;
  focusId: string | null;
}) {
  const seesOthers =
    board.canManage ||
    board.seesWages ||
    board.team.length > 0 ||
    board.requests.some((item) => item.userId !== board.viewerId);
  const views: View[] = ["pengajuan", ...(seesOthers ? (["rekap"] as const) : []), "aturan"];
  const [view, setView] = useState<View>("pengajuan");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <MyStrip board={board} />
      <div role="group" aria-label="Tampilan lembur" className="flex flex-wrap gap-2">
        {views.map((value) => (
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
            {VIEW_LABEL[value]}
          </Button>
        ))}
      </div>
      {view === "pengajuan" ? <RequestList board={board} focusId={focusId} /> : null}
      {view === "rekap" ? <Summary board={board} /> : null}
      {view === "aturan" ? <Rules board={board} /> : null}
    </div>
  );
}
