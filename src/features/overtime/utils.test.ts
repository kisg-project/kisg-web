import { describe, expect, it } from "vitest";
import type { OvertimeRequest } from "./types";
import {
  canCancelOvertime,
  canEditOvertime,
  hoursLabel,
  minutesLabel,
  overtimeCancelNeedsNote,
  overtimeGroup,
  overtimeRange,
  timeOfDayWIB,
  weightedHours,
} from "./utils";

const item = (patch: Partial<OvertimeRequest> = {}): OvertimeRequest => ({
  id: "00000000-0000-4000-8000-000000000001",
  number: "LBR-2026-0001",
  userId: "karyawan",
  fullName: "Karyawan",
  nip: null,
  workDate: "2026-12-28",
  startsAt: "2026-12-28T17:00:00+07:00",
  endsAt: "2026-12-28T20:00:00+07:00",
  minutes: 180,
  dayKind: "hari_kerja",
  sixDayWeek: true,
  reason: "Pengecoran lantai dua",
  status: "menunggu",
  requestedBy: "karyawan",
  requesterName: "Karyawan",
  decidedAt: null,
  decisionNote: null,
  cancelledAt: null,
  cancelNote: null,
  createdAt: "2026-12-27T01:00:00Z",
  signed: false,
  waitingFor: null,
  actualMinutes: null,
  paidMinutes: null,
  weightedHours: null,
  hourlyWage: null,
  amount: null,
  ...patch,
});

const before = Date.parse("2026-12-28T09:00:00+07:00");
const after = Date.parse("2026-12-28T18:00:00+07:00");
const self = { id: "karyawan", canManage: false, teamIds: new Set<string>(), now: before };
const lead = { id: "atasan", canManage: false, teamIds: new Set(["karyawan"]), now: after };
const stranger = { id: "lain", canManage: false, teamIds: new Set<string>(), now: before };
const hr = { id: "hr", canManage: true, teamIds: new Set<string>(), now: after };

describe("lembur", () => {
  it("membagi kelompok status", () => {
    expect(overtimeGroup("menunggu")).toBe("menunggu");
    expect(overtimeGroup("disetujui")).toBe("disetujui");
    expect(overtimeGroup("ditolak")).toBe("selesai");
    expect(overtimeGroup("dibatalkan")).toBe("selesai");
  });

  it("menulis durasi dalam jam dan menit", () => {
    expect(minutesLabel(30)).toBe("30 menit");
    expect(minutesLabel(120)).toBe("2 jam");
    expect(minutesLabel(150)).toBe("2 jam 30 menit");
    expect(minutesLabel(-5)).toBe("0 menit");
    expect(hoursLabel(5.5)).toBe("5,5 jam");
    expect(hoursLabel(2)).toBe("2 jam");
  });

  it("menghitung rentang jam WIB, termasuk yang melewati tengah malam", () => {
    expect(overtimeRange("2026-12-28", "17:00", "20:30")).toEqual({
      startsAt: "2026-12-28T17:00:00+07:00",
      endsAt: "2026-12-28T20:30:00+07:00",
      minutes: 210,
    });
    expect(overtimeRange("2026-12-31", "22:00", "02:00")).toEqual({
      startsAt: "2026-12-31T22:00:00+07:00",
      endsAt: "2027-01-01T02:00:00+07:00",
      minutes: 240,
    });
    expect(timeOfDayWIB("2026-12-28T10:05:00Z")).toBe("17:05");
  });

  it("memakai pengali PP 35/2021 untuk hari kerja", () => {
    expect(weightedHours("hari_kerja", true, 60)).toBe(1.5);
    expect(weightedHours("hari_kerja", true, 180)).toBe(5.5);
    expect(weightedHours("hari_kerja", false, 30)).toBe(0.75);
  });

  it("memakai pengali hari libur sesuai pola kerja 6 atau 5 hari", () => {
    expect(weightedHours("hari_libur", true, 7 * 60)).toBe(14);
    expect(weightedHours("hari_libur", true, 8 * 60)).toBe(17);
    expect(weightedHours("hari_libur", true, 10 * 60)).toBe(25);
    expect(weightedHours("hari_libur", false, 8 * 60)).toBe(16);
    expect(weightedHours("hari_libur", false, 9 * 60)).toBe(19);
    expect(weightedHours("hari_libur", false, 11 * 60)).toBe(27);
  });

  it("mengatur siapa yang boleh mengubah dan membatalkan", () => {
    expect(canEditOvertime(item(), self)).toBe(true);
    expect(canEditOvertime(item(), lead)).toBe(true);
    expect(canEditOvertime(item(), stranger)).toBe(false);
    expect(canEditOvertime(item({ signed: true }), self)).toBe(false);
    expect(canCancelOvertime(item({ status: "disetujui" }), self)).toBe(true);
    expect(canCancelOvertime(item({ status: "disetujui" }), { ...self, now: after })).toBe(false);
    expect(canCancelOvertime(item({ status: "disetujui" }), hr)).toBe(true);
    expect(canCancelOvertime(item({ status: "ditolak" }), hr)).toBe(false);
    expect(overtimeCancelNeedsNote(item({ status: "disetujui" }), lead)).toBe(true);
    expect(overtimeCancelNeedsNote(item({ status: "disetujui" }), self)).toBe(false);
    expect(overtimeCancelNeedsNote(item(), hr)).toBe(false);
  });
});
