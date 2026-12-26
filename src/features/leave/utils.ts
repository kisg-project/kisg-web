import { LEAVE_HALF_LABEL, type LeaveStatus } from "@/config/leave";
import { formatDateWIB } from "@/lib/format";
import type { LeaveRequest, LeaveType } from "./types";

export const ATTACHMENT_PATH = "/portal/cuti/lampiran";

export type LeaveGroup = "menunggu" | "disetujui" | "selesai";

export const LEAVE_GROUP_LABEL: Record<LeaveGroup, string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  selesai: "Ditolak dan batal",
};

export function leaveGroup(status: LeaveStatus): LeaveGroup {
  if (status === "menunggu") return "menunggu";
  if (status === "disetujui") return "disetujui";
  return "selesai";
}

export function daysLabel(days: number): string {
  return `${String(days).replace(".", ",")} hari`;
}

export function leaveDates(item: Pick<LeaveRequest, "startsOn" | "endsOn" | "half">): string {
  if (item.startsOn === item.endsOn) {
    const day = formatDateWIB(item.startsOn);
    return item.half ? `${day}, ${LEAVE_HALF_LABEL[item.half].toLowerCase()}` : day;
  }
  return `${formatDateWIB(item.startsOn)} sampai ${formatDateWIB(item.endsOn)}`;
}

export function needsAttachment(type: Pick<LeaveType, "attachmentRule">, days: number): boolean {
  return (
    type.attachmentRule === "wajib" || (type.attachmentRule === "lebih_dari_sehari" && days > 1)
  );
}

interface Viewer {
  id: string;
  canManage: boolean;
  today: string;
}

const isOwn = (item: LeaveRequest, viewer: Viewer) =>
  item.userId === viewer.id || item.requestedBy === viewer.id;

export function canEditLeave(item: LeaveRequest, viewer: Viewer): boolean {
  return item.status === "menunggu" && !item.signed && (isOwn(item, viewer) || viewer.canManage);
}

export function canCancelLeave(item: LeaveRequest, viewer: Viewer): boolean {
  if (item.status === "menunggu") return isOwn(item, viewer) || viewer.canManage;
  if (item.status !== "disetujui") return false;
  if (viewer.canManage && item.userId !== viewer.id) return true;
  return isOwn(item, viewer) && item.startsOn > viewer.today;
}

export function cancelNeedsNote(item: LeaveRequest, viewer: Viewer): boolean {
  return item.status === "disetujui" && viewer.canManage && item.userId !== viewer.id;
}

export function coversDate(
  item: Pick<LeaveRequest, "startsOn" | "endsOn" | "status">,
  date: string,
): boolean {
  return item.status === "disetujui" && item.startsOn <= date && item.endsOn >= date;
}

export function monthLabel(month: number): string {
  return new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
}
