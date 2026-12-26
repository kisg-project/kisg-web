import { describe, expect, it } from "vitest";
import type { LeaveRequest } from "./types";
import {
  canCancelLeave,
  canEditLeave,
  cancelNeedsNote,
  coversDate,
  daysLabel,
  leaveDates,
  leaveGroup,
  monthLabel,
  needsAttachment,
} from "./utils";

const base: LeaveRequest = {
  id: "11111111-1111-4111-8111-111111111111",
  number: "CUTI-2027-0001",
  userId: "u1",
  fullName: "Rina",
  nip: null,
  typeId: "t1",
  typeName: "Cuti tahunan",
  usesBalance: true,
  paid: true,
  startsOn: "2027-01-12",
  endsOn: "2027-01-14",
  half: null,
  days: 3,
  reason: "Acara keluarga",
  handover: null,
  attachmentPath: null,
  attachmentType: null,
  status: "menunggu",
  requestedBy: "u1",
  requesterName: "Rina",
  decidedAt: null,
  decisionNote: null,
  cancelledAt: null,
  cancelNote: null,
  createdAt: "2027-01-01T00:00:00Z",
  signed: false,
  waitingFor: null,
};

const self = { id: "u1", canManage: false, today: "2027-01-10" };
const hr = { id: "hr", canManage: true, today: "2027-01-10" };
const other = { id: "u2", canManage: false, today: "2027-01-10" };

describe("label cuti", () => {
  it("menulis hari dengan koma", () => {
    expect(daysLabel(3)).toBe("3 hari");
    expect(daysLabel(0.5)).toBe("0,5 hari");
    expect(daysLabel(2.5)).toBe("2,5 hari");
  });

  it("menulis rentang tanggal", () => {
    expect(leaveDates(base)).toBe("12 Januari 2027 sampai 14 Januari 2027");
    expect(leaveDates({ ...base, endsOn: base.startsOn })).toBe("12 Januari 2027");
    expect(leaveDates({ ...base, endsOn: base.startsOn, half: "pagi" })).toBe(
      "12 Januari 2027, setengah hari pagi",
    );
  });

  it("mengelompokkan status", () => {
    expect(leaveGroup("menunggu")).toBe("menunggu");
    expect(leaveGroup("disetujui")).toBe("disetujui");
    expect(leaveGroup("ditolak")).toBe("selesai");
    expect(leaveGroup("dibatalkan")).toBe("selesai");
  });

  it("nama bulan", () => {
    expect(monthLabel(3)).toBe("Maret");
    expect(monthLabel(12)).toBe("Desember");
  });
});

describe("aturan lampiran", () => {
  it("mengikuti jenis dan jumlah hari", () => {
    expect(needsAttachment({ attachmentRule: "tidak" }, 5)).toBe(false);
    expect(needsAttachment({ attachmentRule: "lebih_dari_sehari" }, 1)).toBe(false);
    expect(needsAttachment({ attachmentRule: "lebih_dari_sehari" }, 2)).toBe(true);
    expect(needsAttachment({ attachmentRule: "wajib" }, 0.5)).toBe(true);
  });
});

describe("hak ubah dan batal", () => {
  it("ubah hanya saat menunggu dan belum ditandatangani", () => {
    expect(canEditLeave(base, self)).toBe(true);
    expect(canEditLeave(base, hr)).toBe(true);
    expect(canEditLeave(base, other)).toBe(false);
    expect(canEditLeave({ ...base, signed: true }, self)).toBe(false);
    expect(canEditLeave({ ...base, status: "disetujui" }, self)).toBe(false);
  });

  it("batal sesuai status dan tanggal", () => {
    expect(canCancelLeave(base, self)).toBe(true);
    expect(canCancelLeave(base, other)).toBe(false);
    const approved = { ...base, status: "disetujui" as const };
    expect(canCancelLeave(approved, self)).toBe(true);
    expect(canCancelLeave({ ...approved, startsOn: "2027-01-10" }, self)).toBe(false);
    expect(canCancelLeave({ ...approved, startsOn: "2027-01-01" }, hr)).toBe(true);
    expect(canCancelLeave({ ...base, status: "ditolak" }, hr)).toBe(false);
  });

  it("HR wajib menulis alasan saat membatalkan cuti yang disetujui", () => {
    expect(cancelNeedsNote({ ...base, status: "disetujui" }, hr)).toBe(true);
    expect(cancelNeedsNote(base, hr)).toBe(false);
    expect(cancelNeedsNote({ ...base, status: "disetujui" }, self)).toBe(false);
  });

  it("tanggal tercakup cuti disetujui", () => {
    const approved = { ...base, status: "disetujui" as const };
    expect(coversDate(approved, "2027-01-13")).toBe(true);
    expect(coversDate(approved, "2027-01-15")).toBe(false);
    expect(coversDate(base, "2027-01-13")).toBe(false);
  });
});
