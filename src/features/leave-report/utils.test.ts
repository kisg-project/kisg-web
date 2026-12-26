import { describe, expect, it } from "vitest";
import { leaveReportExportSchema } from "./schemas";
import type { LeaveReport, ReportLeave, ReportOvertime } from "./types";
import { leaveGroup, leaveReportExport, monthRange, recapOf, reportTotals } from "./utils";

const leave = (overrides: Partial<ReportLeave>): ReportLeave => ({
  userId: "u1",
  fullName: "Budi",
  nip: "KIS-001",
  id: "l1",
  number: "CUTI-2026-0001",
  typeName: "Cuti tahunan",
  usesBalance: true,
  paid: true,
  startsOn: "2026-12-01",
  endsOn: "2026-12-02",
  half: null,
  days: 2,
  periodDays: 2,
  ...overrides,
});

const overtime = (overrides: Partial<ReportOvertime>): ReportOvertime => ({
  userId: "u1",
  fullName: "Budi",
  nip: "KIS-001",
  id: "o1",
  number: "LBR-2026-0001",
  workDate: "2026-12-03",
  startsAt: "2026-12-03T10:00:00Z",
  endsAt: "2026-12-03T12:00:00Z",
  dayKind: "hari_kerja",
  minutes: 120,
  actualMinutes: 110,
  paidMinutes: 90,
  weightedHours: 2.5,
  amount: 75000,
  ...overrides,
});

const report = (overrides: Partial<LeaveReport> = {}): LeaveReport => ({
  month: "2026-12",
  from: "2026-12-01",
  to: "2026-12-31",
  label: "Desember 2026",
  seesWages: true,
  leaves: [
    leave({}),
    leave({
      id: "l2",
      number: "CUTI-2026-0002",
      typeName: "Sakit",
      usesBalance: false,
      periodDays: 1,
    }),
    leave({
      id: "l3",
      number: "CUTI-2026-0003",
      userId: "u2",
      fullName: "Ani",
      nip: null,
      typeName: "Cuti tanpa upah",
      usesBalance: false,
      paid: false,
      half: "pagi",
      periodDays: 0.5,
    }),
  ],
  overtime: [
    overtime({}),
    overtime({
      id: "o2",
      number: "LBR-2026-0002",
      paidMinutes: 30,
      weightedHours: 0.75,
      amount: 22500,
    }),
  ],
  ...overrides,
});

describe("monthRange", () => {
  it("mengambil hari pertama dan terakhir bulan", () => {
    expect(monthRange("2026-02")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
      label: "Februari 2026",
    });
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(monthRange("2026-12")).toMatchObject({ to: "2026-12-31", label: "Desember 2026" });
  });
});

describe("leaveGroup", () => {
  it("membedakan cuti, izin, dan tanpa upah", () => {
    expect(leaveGroup({ paid: true, usesBalance: true })).toBe("cuti");
    expect(leaveGroup({ paid: true, usesBalance: false })).toBe("izin");
    expect(leaveGroup({ paid: false, usesBalance: true })).toBe("tanpa_upah");
  });
});

describe("recapOf", () => {
  it("menjumlahkan hari dan lembur per karyawan, urut nama", () => {
    expect(recapOf(report())).toEqual([
      {
        userId: "u2",
        fullName: "Ani",
        nip: null,
        leaveDays: 0,
        permitDays: 0,
        unpaidDays: 0.5,
        overtimeCount: 0,
        paidMinutes: 0,
        weightedHours: 0,
        amount: null,
      },
      {
        userId: "u1",
        fullName: "Budi",
        nip: "KIS-001",
        leaveDays: 2,
        permitDays: 1,
        unpaidDays: 0,
        overtimeCount: 2,
        paidMinutes: 120,
        weightedHours: 3.25,
        amount: 97500,
      },
    ]);
  });

  it("upah tetap kosong kalau tidak terlihat", () => {
    const [row] = recapOf(report({ overtime: [overtime({ amount: null })], leaves: [] }));
    expect(row?.amount).toBeNull();
  });

  it("total seluruh karyawan", () => {
    expect(reportTotals(recapOf(report()))).toEqual({
      leaveDays: 2,
      permitDays: 1,
      unpaidDays: 0.5,
      overtimeCount: 2,
      paidMinutes: 120,
      weightedHours: 3.25,
      amount: 97500,
    });
  });
});

describe("leaveReportExport", () => {
  it("tiga sheet dengan total dan kolom upah", () => {
    const file = leaveReportExport(report(), "2026-12-26T03:00:00Z");
    expect(file).toMatchObject({
      fileName: "laporan cuti dan lembur 2026-12",
      title: "Laporan cuti, izin, dan lembur",
      period: "Desember 2026",
    });
    expect(file.sheets.map((sheet) => sheet.name)).toEqual(["Rekap", "Cuti dan izin", "Lembur"]);
    const [recap, leaves, extra] = file.sheets;
    expect(recap?.columns.at(-1)).toEqual({ header: "Upah lembur", kind: "rupiah" });
    expect(recap?.rows[1]).toEqual(["Budi", "KIS-001", 2, 1, 0, 2, 2, 3.25, 97500]);
    expect(recap?.totals).toEqual(["Total", null, 2, 1, 0.5, 2, 2, 3.25, 97500]);
    expect(leaves?.rows[2]).toEqual([
      "CUTI-2026-0003",
      "Ani",
      "Cuti tanpa upah",
      "2026-12-01",
      "2026-12-02",
      "Setengah hari pagi",
      0.5,
    ]);
    expect(leaves?.totals?.at(-1)).toBe(3.5);
    expect(extra?.rows[0]).toEqual([
      "LBR-2026-0001",
      "Budi",
      "2026-12-03",
      "17.00 sampai 19.00",
      "Hari kerja",
      2,
      1.83,
      1.5,
      2.5,
      75000,
    ]);
    expect(extra?.totals).toEqual(["Total", null, null, null, null, 4, null, 2, 3.25, 97500]);
  });

  it("tanpa kolom upah untuk yang tidak berhak", () => {
    const file = leaveReportExport(report({ seesWages: false }), "2026-12-26T03:00:00Z");
    expect(file.sheets[0]?.columns.map((column) => column.header)).not.toContain("Upah lembur");
    expect(file.sheets[0]?.rows[1]).toHaveLength(8);
    expect(file.sheets[2]?.rows[0]).toHaveLength(9);
  });
});

describe("leaveReportExportSchema", () => {
  it("menerima bulan dan format", () => {
    expect(leaveReportExportSchema.safeParse({ month: "2026-12", format: "pdf" }).success).toBe(
      true,
    );
    const bad = leaveReportExportSchema.safeParse({ month: "2026-13", format: "xlsx" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe("Pilih bulan.");
  });
});
