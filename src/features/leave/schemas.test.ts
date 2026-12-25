import { describe, expect, it } from "vitest";
import {
  holidaySchema,
  leaveAdjustSchema,
  leaveRequestSchema,
  leaveSettingsSchema,
  leaveTypeSchema,
} from "./schemas";

const request = {
  id: null,
  userId: null,
  typeId: "11111111-1111-4111-8111-111111111111",
  startsOn: "2027-01-12",
  endsOn: "2027-01-12",
  half: null,
  reason: "Acara keluarga",
  handover: "",
  attachmentPath: null,
  attachmentType: null,
};

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe("skema pengajuan cuti", () => {
  it("menerima pengajuan lengkap", () => {
    expect(leaveRequestSchema.safeParse(request).success).toBe(true);
    expect(leaveRequestSchema.safeParse({ ...request, half: "pagi" }).success).toBe(true);
  });

  it("menolak tanggal terbalik dan setengah hari lebih dari satu tanggal", () => {
    expect(messages(leaveRequestSchema.safeParse({ ...request, endsOn: "2027-01-11" }))).toContain(
      "Tanggal selesai tidak boleh sebelum tanggal mulai.",
    );
    expect(
      messages(leaveRequestSchema.safeParse({ ...request, endsOn: "2027-01-13", half: "siang" })),
    ).toContain("Setengah hari hanya untuk satu tanggal.");
  });

  it("menolak alasan pendek, serah terima pendek, dan lampiran setengah", () => {
    expect(messages(leaveRequestSchema.safeParse({ ...request, reason: "ok" }))).toContain(
      "Tulis alasan minimal 5 karakter.",
    );
    expect(messages(leaveRequestSchema.safeParse({ ...request, handover: "ab" }))).toContain(
      "Serah terima tugas minimal 3 karakter.",
    );
    expect(
      messages(leaveRequestSchema.safeParse({ ...request, attachmentPath: "u/a.pdf" })),
    ).toContain("Lampiran tidak lengkap. Unggah ulang.");
  });
});

describe("skema pengaturan cuti", () => {
  it("penyesuaian saldo kelipatan 0,5 dan bukan 0", () => {
    const base = { userId: request.typeId, days: 1.5, note: "Kompensasi lembur" };
    expect(leaveAdjustSchema.safeParse(base).success).toBe(true);
    expect(leaveAdjustSchema.safeParse({ ...base, days: -2 }).success).toBe(true);
    expect(messages(leaveAdjustSchema.safeParse({ ...base, days: 0 }))).toContain(
      "Jumlah hari tidak boleh 0.",
    );
    expect(messages(leaveAdjustSchema.safeParse({ ...base, days: 1.2 }))).toContain(
      "Isi kelipatan 0,5 hari.",
    );
  });

  it("aturan cuti tahunan", () => {
    const base = {
      annualDays: 12,
      eligibleAfterMonths: 12,
      prorateFirstYear: true,
      carryOverMax: 0,
      carryOverExpiresMonth: 3,
    };
    expect(leaveSettingsSchema.safeParse(base).success).toBe(true);
    expect(leaveSettingsSchema.safeParse({ ...base, annualDays: 61 }).success).toBe(false);
    expect(leaveSettingsSchema.safeParse({ ...base, carryOverExpiresMonth: 13 }).success).toBe(
      false,
    );
  });

  it("jenis cuti kalender tidak bisa setengah hari atau memotong saldo", () => {
    const base = {
      id: null,
      name: "Cuti haji",
      description: "",
      usesBalance: false,
      paid: true,
      attachmentRule: "tidak" as const,
      dayBasis: "kalender" as const,
      allowHalfDay: false,
      minNoticeDays: 0,
      maxDays: 40,
      gender: null,
    };
    expect(leaveTypeSchema.safeParse(base).success).toBe(true);
    expect(messages(leaveTypeSchema.safeParse({ ...base, allowHalfDay: true }))).toContain(
      "Setengah hari hanya untuk jenis yang dihitung hari kerja.",
    );
    expect(messages(leaveTypeSchema.safeParse({ ...base, usesBalance: true }))).toContain(
      "Jenis yang memotong saldo dihitung hari kerja.",
    );
  });

  it("hari libur", () => {
    expect(
      holidaySchema.safeParse({ date: "2027-01-01", name: "Tahun Baru", kind: "libur_nasional" })
        .success,
    ).toBe(true);
    expect(holidaySchema.safeParse({ date: "2027-01-01", name: "TB", kind: "x" }).success).toBe(
      false,
    );
  });
});
