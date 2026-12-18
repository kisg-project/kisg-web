import { describe, expect, it } from "vitest";
import { toJakartaDateString } from "@/lib/format";
import {
  cycleSchema,
  goalsSchema,
  managerScoresSchema,
  scoresSchema,
  templateSchema,
} from "./schemas";

const ID = "00000000-0000-4000-8000-000000000001";
const today = toJakartaDateString(new Date());
const later = (days: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

describe("schema penilaian kinerja", () => {
  it("periode wajib berurutan dan tenggat tidak lewat", () => {
    const base = {
      name: "Semester 1 2027",
      periodStart: later(-30),
      periodEnd: later(150),
      selfDue: later(160),
      managerDue: later(170),
    };
    expect(cycleSchema.safeParse(base).success).toBe(true);
    const messages = (input: typeof base) =>
      cycleSchema.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];
    expect(messages({ ...base, periodEnd: base.periodStart })).toContain(
      "Akhir periode harus setelah awal periode.",
    );
    expect(messages({ ...base, selfDue: later(-1) })).toContain(
      "Tenggat penilaian diri paling cepat hari ini.",
    );
    expect(messages({ ...base, managerDue: later(150) })).toContain(
      "Tenggat atasan tidak boleh sebelum tenggat penilaian diri.",
    );
  });

  it("total bobot sasaran wajib 100 persen", () => {
    const ok = goalsSchema.safeParse({
      reviewId: ID,
      goals: [
        { title: "Booking unit", target: "6 unit", weight: 60 },
        { title: "Survei lokasi", weight: 40 },
      ],
    });
    expect(ok.success).toBe(true);
    const bad = goalsSchema.safeParse({
      reviewId: ID,
      goals: [{ title: "Booking unit", weight: 70 }],
    });
    expect(bad.error?.issues[0]?.message).toBe("Total bobot harus 100 persen (sekarang 70).");
    expect(
      goalsSchema.safeParse({ reviewId: ID, goals: [{ title: "ab", weight: 100 }] }).success,
    ).toBe(false);
  });

  it("nilai 1 sampai 5 dan catatan atasan wajib", () => {
    const scores = [{ id: ID, score: 4 }];
    expect(scoresSchema.safeParse({ reviewId: ID, scores }).success).toBe(true);
    expect(scoresSchema.safeParse({ reviewId: ID, scores: [{ id: ID, score: 0 }] }).success).toBe(
      false,
    );
    expect(managerScoresSchema.safeParse({ reviewId: ID, scores, comment: "" }).success).toBe(
      false,
    );
    expect(
      managerScoresSchema.safeParse({ reviewId: ID, scores, comment: "Kinerja baik." }).success,
    ).toBe(true);
  });

  it("template kompetensi minimal satu butir", () => {
    expect(templateSchema.safeParse({ positionId: null, items: [] }).success).toBe(false);
    expect(
      templateSchema.parse({ positionId: null, items: [{ name: "Disiplin" }] }).items[0],
    ).toEqual({ name: "Disiplin", description: "" });
  });
});
