import {
  ANNOUNCEMENT_AUDIENCE_LABEL,
  ANNOUNCEMENT_SCHEDULE_DAYS,
  type AnnouncementAudience,
} from "@/config/announcements";
import { ROLE_LABELS, type AppRole } from "@/config/roles";
import type { AnnouncementOption } from "./types";

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function wibInputToIso(value: string): string | null {
  const match = LOCAL.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const date = new Date(
    `${year ?? ""}-${month ?? ""}-${day ?? ""}T${hour ?? ""}:${minute ?? ""}:00+07:00`,
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isoToWibInput(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function scheduleTooFar(value: string, now = Date.now()): boolean {
  const iso = wibInputToIso(value);
  if (!iso) return false;
  return new Date(iso).getTime() > now + ANNOUNCEMENT_SCHEDULE_DAYS * 86_400_000;
}

export type AnnouncementState = "terjadwal" | "tayang" | "ditarik";

export const ANNOUNCEMENT_STATE_LABEL: Record<AnnouncementState, string> = {
  terjadwal: "Terjadwal",
  tayang: "Tayang",
  ditarik: "Ditarik",
};

export function announcementState(
  item: { publishAt: string; withdrawnAt: string | null; notifiedAt: string | null },
  now = Date.now(),
): AnnouncementState {
  if (item.withdrawnAt) return "ditarik";
  if (!item.notifiedAt && new Date(item.publishAt).getTime() > now) return "terjadwal";
  return "tayang";
}

export function audienceSummary(
  item: {
    audience: AnnouncementAudience;
    departmentIds: readonly string[];
    roles: readonly AppRole[];
    locationIds: readonly string[];
  },
  departments: readonly AnnouncementOption[],
  locations: readonly AnnouncementOption[],
): string {
  const names = (ids: readonly string[], options: readonly AnnouncementOption[]) =>
    ids.map((id) => options.find((option) => option.id === id)?.name ?? "Tidak dikenal").join(", ");
  if (item.audience === "departemen") return `Departemen ${names(item.departmentIds, departments)}`;
  if (item.audience === "role") return item.roles.map((role) => ROLE_LABELS[role]).join(", ");
  if (item.audience === "lokasi") return `Lokasi ${names(item.locationIds, locations)}`;
  return ANNOUNCEMENT_AUDIENCE_LABEL.semua;
}

export function readSummary(reads: number, recipients: number): string {
  return `Dibaca ${String(reads)} dari ${String(recipients)}`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
