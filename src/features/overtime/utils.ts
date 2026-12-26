import type { OvertimeDayKind, OvertimeStatus } from "@/config/overtime";
import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import type { OvertimeRequest } from "./types";

export type OvertimeGroup = "menunggu" | "disetujui" | "selesai";

export const OVERTIME_GROUP_LABEL: Record<OvertimeGroup, string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  selesai: "Ditolak dan batal",
};

export function overtimeGroup(status: OvertimeStatus): OvertimeGroup {
  if (status === "menunggu") return "menunggu";
  if (status === "disetujui") return "disetujui";
  return "selesai";
}

export function minutesLabel(minutes: number): string {
  const safe = Math.max(Math.round(minutes), 0);
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${String(rest)} menit`;
  return rest === 0 ? `${String(hours)} jam` : `${String(hours)} jam ${String(rest)} menit`;
}

export function hoursLabel(hours: number): string {
  return `${String(Math.round(hours * 100) / 100).replace(".", ",")} jam`;
}

function addDay(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

export function overtimeRange(
  workDate: string,
  startTime: string,
  endTime: string,
): { startsAt: string; endsAt: string; minutes: number } {
  const endDate = endTime <= startTime ? addDay(workDate) : workDate;
  const startsAt = `${workDate}T${startTime}:00+07:00`;
  const endsAt = `${endDate}T${endTime}:00+07:00`;
  return {
    startsAt,
    endsAt,
    minutes: Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000),
  };
}

export function timeOfDayWIB(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

export function overtimeTimes(item: Pick<OvertimeRequest, "workDate" | "startsAt" | "endsAt">) {
  return `${formatDateWIB(item.workDate)}, ${formatTimeWIB(item.startsAt)} sampai ${formatTimeWIB(item.endsAt)}`;
}

export function weightedHours(kind: OvertimeDayKind, sixDayWeek: boolean, minutes: number) {
  const hours = Math.max(minutes, 0) / 60;
  if (kind === "hari_kerja")
    return Math.round((1.5 * Math.min(hours, 1) + 2 * Math.max(hours - 1, 0)) * 100) / 100;
  const base = sixDayWeek ? 7 : 8;
  return (
    Math.round(
      (2 * Math.min(hours, base) +
        3 * Math.min(Math.max(hours - base, 0), 1) +
        4 * Math.max(hours - base - 1, 0)) *
        100,
    ) / 100
  );
}

interface Viewer {
  id: string;
  canManage: boolean;
  teamIds: ReadonlySet<string>;
  now: number;
}

const isOwn = (item: OvertimeRequest, viewer: Viewer) =>
  item.userId === viewer.id || item.requestedBy === viewer.id;

const leads = (item: OvertimeRequest, viewer: Viewer) =>
  item.userId !== viewer.id && (viewer.canManage || viewer.teamIds.has(item.userId));

export function canEditOvertime(item: OvertimeRequest, viewer: Viewer): boolean {
  return item.status === "menunggu" && !item.signed && (isOwn(item, viewer) || leads(item, viewer));
}

export function canCancelOvertime(item: OvertimeRequest, viewer: Viewer): boolean {
  if (item.status === "menunggu") return isOwn(item, viewer) || leads(item, viewer);
  if (item.status !== "disetujui") return false;
  if (leads(item, viewer)) return true;
  return isOwn(item, viewer) && Date.parse(item.startsAt) > viewer.now;
}

export function overtimeCancelNeedsNote(item: OvertimeRequest, viewer: Viewer): boolean {
  return item.status === "disetujui" && leads(item, viewer);
}
