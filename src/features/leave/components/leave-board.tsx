"use client";

import { useState } from "react";
import {
  Calendar03Icon,
  CalendarRemove01Icon,
  Clock01Icon,
  File02Icon,
  TaskDone01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  HOLIDAY_KIND_LABEL,
  LEAVE_ATTACHMENT_RULE_LABEL,
  LEAVE_DAY_BASIS_LABEL,
  LEAVE_GRANT_KIND_LABEL,
  LEAVE_STATUS_LABEL,
} from "@/config/leave";
import { GENDER_LABEL } from "@/config/hr";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import type { LeaveBoard, LeaveRequest } from "../types";
import {
  ATTACHMENT_PATH,
  LEAVE_GROUP_LABEL,
  canCancelLeave,
  canEditLeave,
  cancelNeedsNote,
  daysLabel,
  leaveDates,
  leaveGroup,
  monthLabel,
  type LeaveGroup,
} from "../utils";
import {
  AdjustBalanceDialog,
  HolidayDialog,
  LeaveSettingsDialog,
  LeaveTypeDialog,
  RemoveHolidayDialog,
  RemoveLeaveTypeDialog,
} from "./leave-admin";
import { CancelLeaveDialog, LeaveRequestDialog } from "./leave-dialogs";

type View = "pengajuan" | "jadwal" | "saldo" | "jenis" | "libur";

const VIEW_LABEL: Record<View, string> = {
  pengajuan: "Pengajuan",
  jadwal: "Jadwal cuti",
  saldo: "Saldo karyawan",
  jenis: "Jenis dan aturan",
  libur: "Hari libur",
};

function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function LeaveFacts({ item }: { item: LeaveRequest }) {
  return (
    <DetailRows
      rows={[
        ["Karyawan", item.nip ? `${item.fullName}, ${item.nip}` : item.fullName],
        ["Tanggal", leaveDates(item)],
        ["Lama", daysLabel(item.days)],
        ["Upah", item.paid ? "Tetap dibayar" : "Tidak dibayar"],
        ["Alasan", item.reason],
        ...(item.handover ? ([["Serah terima", item.handover]] as const) : []),
        ...(item.attachmentPath
          ? ([
              [
                "Lampiran",
                <a
                  key="lampiran"
                  href={`${ATTACHMENT_PATH}?cuti=${item.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-2"
                >
                  <Icon icon={File02Icon} size={16} />
                  Buka lampiran {item.number}
                </a>,
              ],
            ] as const)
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

function BalanceStrip({ board }: { board: LeaveBoard }) {
  const balance = board.balance;
  if (!balance) return null;
  const hint =
    balance.eligibleOn && balance.eligibleOn > board.today && balance.available === 0
      ? `Hak cuti tahunan mulai ${formatDateWIB(balance.eligibleOn)}`
      : balance.carryExpiresOn
        ? `Sisa tahun lalu berlaku sampai ${formatDateWIB(balance.carryExpiresOn)}`
        : balance.nextGrantOn
          ? `Hak cuti berikutnya ${formatDateWIB(balance.nextGrantOn)}`
          : undefined;
  return (
    <StatStrip columns={3} aria-label="Saldo cuti saya" role="group">
      <StatCard
        icon={CalendarRemove01Icon}
        tone="orange"
        label="Saldo cuti tahunan"
        value={daysLabel(Math.max(balance.available - balance.pending, 0))}
        {...(hint ? { hint } : {})}
      />
      <StatCard
        icon={Clock01Icon}
        tone="amber"
        label="Sedang diajukan"
        value={daysLabel(balance.pending)}
      />
      <StatCard
        icon={TaskDone01Icon}
        tone="green"
        label="Sudah dipakai"
        value={daysLabel(balance.used)}
      />
    </StatStrip>
  );
}

function RequestList({ board, focusId }: { board: LeaveBoard; focusId: string | null }) {
  const seesOthers = board.requests.some((item) => item.userId !== board.viewerId);
  const focused = board.requests.find((item) => item.id === focusId);
  const [group, setGroup] = useState<LeaveGroup | "semua">(
    focused ? leaveGroup(focused.status) : seesOthers ? "menunggu" : "semua",
  );
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const viewer = { id: board.viewerId, canManage: board.canManage, today: board.today };
  const scoped = board.requests.filter(
    (item) =>
      !needle ||
      item.number.toLowerCase().includes(needle) ||
      item.fullName.toLowerCase().includes(needle) ||
      item.typeName.toLowerCase().includes(needle),
  );
  const visible = scoped.filter((item) => group === "semua" || leaveGroup(item.status) === group);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari nomor, nama, atau jenis"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {board.canManage && board.employees.length > 0 ? (
            <LeaveRequestDialog board={board} forOthers />
          ) : null}
          {board.canRequest ? <LeaveRequestDialog board={board} forOthers={false} /> : null}
        </div>
      </div>
      {seesOthers ? (
        <div role="group" aria-label="Kelompok pengajuan" className="flex flex-wrap gap-2">
          {(["semua", ...Object.keys(LEAVE_GROUP_LABEL)] as (LeaveGroup | "semua")[]).map(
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
                {value === "semua" ? "Semua" : LEAVE_GROUP_LABEL[value]}
                <span className="tabular-nums">
                  {value === "semua"
                    ? scoped.length
                    : scoped.filter((item) => leaveGroup(item.status) === value).length}
                </span>
              </Button>
            ),
          )}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title={seesOthers ? "Tidak ada pengajuan di kelompok ini." : "Belum ada pengajuan cuti."}
          description={
            board.canRequest
              ? "Ajukan cuti atau izin dari tombol Ajukan cuti."
              : "Pengajuan karyawan tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Daftar pengajuan cuti"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((item) => {
            const editable = canEditLeave(item, viewer);
            const cancellable = canCancelLeave(item, viewer);
            return (
              <DetailCard
                key={item.id}
                itemLabel={`Cuti ${item.number}`}
                title={
                  item.userId === board.viewerId
                    ? item.typeName
                    : `${item.fullName}, ${item.typeName}`
                }
                meta={`${leaveDates(item)}, ${daysLabel(item.days)}`}
                defaultOpen={item.id === focusId}
                leading={
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                    <Icon icon={CalendarRemove01Icon} size={20} />
                  </span>
                }
                status={<Badge variant="outline">{LEAVE_STATUS_LABEL[item.status]}</Badge>}
                dialogTitle={`${item.typeName} ${item.number}`}
                dialogDescription={LEAVE_STATUS_LABEL[item.status]}
                dialogIcon={CalendarRemove01Icon}
                actions={
                  editable || cancellable ? (
                    <>
                      {cancellable ? (
                        <CancelLeaveDialog item={item} needsNote={cancelNeedsNote(item, viewer)} />
                      ) : null}
                      {editable ? (
                        <LeaveRequestDialog board={board} forOthers={board.canManage} item={item} />
                      ) : null}
                    </>
                  ) : undefined
                }
              >
                <LeaveFacts item={item} />
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Schedule({ board }: { board: LeaveBoard }) {
  const until = addDays(board.today, 30);
  const upcoming = board.requests
    .filter(
      (item) => item.status === "disetujui" && item.endsOn >= board.today && item.startsOn <= until,
    )
    .toSorted(
      (a, b) => a.startsOn.localeCompare(b.startsOn) || a.fullName.localeCompare(b.fullName, "id"),
    );
  const today = upcoming.filter((item) => item.startsOn <= board.today);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatStrip columns={3} aria-label="Ringkasan jadwal cuti" role="group">
        <StatCard
          icon={UserGroupIcon}
          tone="orange"
          label="Cuti hari ini"
          value={String(today.length)}
        />
        <StatCard
          icon={Calendar03Icon}
          tone="violet"
          label="Cuti 30 hari ke depan"
          value={String(upcoming.length)}
        />
        <StatCard
          icon={Clock01Icon}
          tone="amber"
          label="Menunggu persetujuan"
          value={String(board.requests.filter((item) => item.status === "menunggu").length)}
        />
      </StatStrip>
      {upcoming.length === 0 ? (
        <EmptyState
          title="Tidak ada cuti 30 hari ke depan."
          description="Cuti yang sudah disetujui tampil di sini."
        />
      ) : (
        <ul
          aria-label="Jadwal cuti"
          className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          {upcoming.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span className="grid min-w-0 gap-0.5 text-xs">
                <span className="text-[0.8125rem] font-semibold">{item.fullName}</span>
                <span className="text-muted-foreground">
                  {item.typeName}, {leaveDates(item)}
                </span>
              </span>
              <span className="text-xs font-medium tabular-nums">{daysLabel(item.days)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Balances({ board }: { board: LeaveBoard }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = board.employees.filter(
    (item) =>
      !needle ||
      item.fullName.toLowerCase().includes(needle) ||
      item.nip.toLowerCase().includes(needle),
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="w-full sm:max-w-xs">
        <TextField
          label="Cari nama atau NIP"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </div>
      {visible.length === 0 ? (
        <EmptyState title="Karyawan tidak ditemukan." description="Ubah kata pencarian." />
      ) : (
        <ul
          aria-label="Saldo cuti karyawan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((employee) => (
            <DetailCard
              key={employee.userId}
              itemLabel={`Saldo ${employee.fullName}`}
              title={employee.fullName}
              meta={employee.nip}
              status={
                <Badge variant="outline" className="tabular-nums">
                  {daysLabel(employee.available)}
                </Badge>
              }
              dialogTitle={`Saldo cuti ${employee.fullName}`}
              dialogDescription={`Tersedia ${daysLabel(employee.available)}, sedang diajukan ${daysLabel(employee.pending)}`}
              dialogIcon={CalendarRemove01Icon}
              actions={
                employee.userId !== board.viewerId ? (
                  <AdjustBalanceDialog employee={employee} />
                ) : undefined
              }
            >
              {employee.grants.length === 0 ? (
                <p className="text-[0.8125rem] text-muted-foreground">
                  Belum ada hak cuti yang berlaku.
                </p>
              ) : (
                <DetailSection title="Hak cuti">
                  <ul className="grid gap-2">
                    {employee.grants.map((grant) => (
                      <li
                        key={grant.id}
                        className="grid gap-0.5 rounded-lg border border-(--line-strong) px-3 py-2 text-[0.8125rem]"
                      >
                        <span className="flex items-center justify-between gap-2 font-semibold">
                          {LEAVE_GRANT_KIND_LABEL[grant.kind]} {grant.year}
                          <span className="tabular-nums">
                            {daysLabel(grant.left)} dari {daysLabel(grant.days)}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateWIB(grant.startsOn)} sampai {formatDateWIB(grant.expiresOn)}
                          {grant.note ? `, ${grant.note}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </DetailSection>
              )}
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}

function Types({ board }: { board: LeaveBoard }) {
  const { settings } = board;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section
        aria-label="Aturan cuti tahunan"
        className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5 sm:flex sm:items-center sm:justify-between"
      >
        <p className="text-[0.8125rem]">
          {`${daysLabel(settings.annualDays)} per tahun setelah ${String(settings.eligibleAfterMonths)} bulan bekerja`}
          {settings.prorateFirstYear ? ", tahun pertama sebanding sisa bulan" : ""}
          {settings.carryOverMax > 0
            ? `. Sisa paling banyak ${daysLabel(settings.carryOverMax)} dibawa sampai akhir ${monthLabel(settings.carryOverExpiresMonth)}.`
            : ". Sisa cuti tidak dibawa ke tahun berikutnya."}
        </p>
        {board.canEditRules ? (
          <div className="flex flex-wrap gap-2">
            <LeaveSettingsDialog settings={settings} />
            <LeaveTypeDialog />
          </div>
        ) : null}
      </section>
      <ul
        aria-label="Jenis cuti"
        className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
      >
        {board.types.map((type) => (
          <li
            key={type.id}
            aria-label={`Jenis ${type.name}`}
            className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3"
          >
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-semibold">{type.name}</p>
              <p className="text-xs text-muted-foreground">
                {[
                  type.usesBalance ? "Memotong saldo" : null,
                  type.paid ? "Dibayar" : "Tidak dibayar",
                  LEAVE_DAY_BASIS_LABEL[type.dayBasis],
                  type.maxDays ? `Paling lama ${daysLabel(type.maxDays)}` : null,
                  type.allowHalfDay ? "Bisa setengah hari" : null,
                  type.minNoticeDays > 0
                    ? `Diajukan ${String(type.minNoticeDays)} hari sebelumnya`
                    : null,
                  LEAVE_ATTACHMENT_RULE_LABEL[type.attachmentRule],
                  type.gender ? GENDER_LABEL[type.gender] : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            {board.canEditRules ? (
              <div className="flex flex-wrap justify-end gap-2">
                <RemoveLeaveTypeDialog type={type} />
                <LeaveTypeDialog type={type} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Holidays({ board }: { board: LeaveBoard }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {board.canManage ? (
        <div className="flex justify-end">
          <HolidayDialog />
        </div>
      ) : null}
      {board.holidays.length === 0 ? (
        <EmptyState
          title="Belum ada hari libur tahun ini."
          description={
            board.canManage
              ? "Tambahkan dari tombol Tambah hari libur."
              : "Hari libur dari HR tampil di sini."
          }
        />
      ) : (
        <ul
          aria-label="Hari libur"
          className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
        >
          {board.holidays.map((holiday) => (
            <li
              key={holiday.date}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span className="grid min-w-0 gap-0.5 text-xs">
                <span className="text-[0.8125rem] font-semibold">{holiday.name}</span>
                <span className="text-muted-foreground">
                  {formatDateWIB(holiday.date)}, {HOLIDAY_KIND_LABEL[holiday.kind].toLowerCase()}
                </span>
              </span>
              {board.canManage ? (
                <span className="flex flex-wrap gap-2">
                  <RemoveHolidayDialog holiday={holiday} />
                  <HolidayDialog holiday={holiday} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LeaveBoardView({ board, focusId }: { board: LeaveBoard; focusId: string | null }) {
  const seesOthers =
    board.canManage || board.requests.some((item) => item.userId !== board.viewerId);
  const views: View[] = [
    "pengajuan",
    ...(seesOthers ? (["jadwal"] as const) : []),
    ...(board.canManage ? (["saldo"] as const) : []),
    "jenis",
    "libur",
  ];
  const [view, setView] = useState<View>("pengajuan");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <BalanceStrip board={board} />
      <div role="group" aria-label="Tampilan cuti" className="flex flex-wrap gap-2">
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
      {view === "jadwal" ? <Schedule board={board} /> : null}
      {view === "saldo" ? <Balances board={board} /> : null}
      {view === "jenis" ? <Types board={board} /> : null}
      {view === "libur" ? <Holidays board={board} /> : null}
    </div>
  );
}
