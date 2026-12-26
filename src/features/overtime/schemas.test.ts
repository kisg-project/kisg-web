import { describe, expect, it } from "vitest";
import { overtimeCancelSchema, overtimeRequestSchema, overtimeSettingsSchema } from "./schemas";

const valid = {
  id: null,
  userId: null,
  workDate: "2026-12-28",
  startTime: "17:00",
  endTime: "20:00",
  reason: "Pengecoran lantai dua",
};

describe("schema lembur", () => {
  it("menerima pengajuan yang lengkap", () => {
    expect(overtimeRequestSchema.safeParse(valid).success).toBe(true);
  });

  it("menolak jam dan alasan yang tidak valid", () => {
    const result = overtimeRequestSchema.safeParse({
      ...valid,
      startTime: "25:00",
      endTime: "25:00",
      reason: "ok",
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message) ?? [];
    expect(messages).toContain("Isi jam mulai.");
    expect(messages).toContain("Tulis pekerjaan lembur minimal 5 karakter.");
  });

  it("menolak jam selesai sama dengan jam mulai", () => {
    const result = overtimeRequestSchema.safeParse({ ...valid, endTime: "17:00" });
    expect(result.error?.issues[0]?.message).toBe("Jam selesai harus berbeda dari jam mulai.");
  });

  it("membatasi catatan pembatalan", () => {
    expect(
      overtimeCancelSchema.safeParse({ id: "00000000-0000-4000-8000-000000000001", note: "" })
        .success,
    ).toBe(true);
    expect(
      overtimeCancelSchema.safeParse({
        id: "00000000-0000-4000-8000-000000000001",
        note: "x".repeat(501),
      }).success,
    ).toBe(false);
  });

  it("memeriksa aturan lembur", () => {
    const rules = {
      workdayMaxMinutes: 240,
      weeklyMaxMinutes: 1080,
      restDayMaxMinutes: 660,
      roundMinutes: 30,
      requestBefore: true,
    };
    expect(overtimeSettingsSchema.safeParse(rules).success).toBe(true);
    expect(overtimeSettingsSchema.safeParse({ ...rules, roundMinutes: 20 }).success).toBe(false);
    expect(overtimeSettingsSchema.safeParse({ ...rules, workdayMaxMinutes: 10 }).success).toBe(
      false,
    );
  });
});
