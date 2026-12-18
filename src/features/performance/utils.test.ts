import { describe, expect, it } from "vitest";
import type { PerformanceReview } from "./types";
import {
  actionFor,
  competencyScoreOf,
  finalScoreOf,
  formatScore,
  goalScoreOf,
  gradeOf,
  previewScore,
  semesterOf,
  waitingOn,
  weightTotal,
} from "./utils";

function review(patch: Partial<PerformanceReview> = {}): PerformanceReview {
  return {
    id: "r1",
    cycleId: "c1",
    cycleName: "Semester 1 2027",
    cycleStatus: "berjalan",
    periodStart: "2027-01-01",
    periodEnd: "2027-06-30",
    selfDue: "2027-07-07",
    managerDue: "2027-07-14",
    goalWeight: 60,
    userId: "u1",
    fullName: "Budi Santoso",
    nip: "KIS-2026-0001",
    positionTitle: "Marketing",
    appraiserId: "a1",
    appraiserName: "Sari Dewi",
    status: "sasaran",
    goalsSetAt: null,
    selfSubmittedAt: null,
    managerSubmittedAt: null,
    finalizedAt: null,
    acknowledgedAt: null,
    selfComment: null,
    managerComment: null,
    hrNote: null,
    employeeComment: null,
    goalScore: null,
    competencyScore: null,
    finalScore: null,
    grade: null,
    isMine: false,
    canAppraise: false,
    items: [],
    ...patch,
  };
}

describe("nilai penilaian kinerja", () => {
  it("predikat mengikuti ambang A sampai E", () => {
    expect(gradeOf(4.5)).toBe("A");
    expect(gradeOf(4.49)).toBe("B");
    expect(gradeOf(3.5)).toBe("B");
    expect(gradeOf(2.5)).toBe("C");
    expect(gradeOf(1.5)).toBe("D");
    expect(gradeOf(1.49)).toBe("E");
    expect(gradeOf(null)).toBeNull();
  });

  it("nilai sasaran memakai bobot, kompetensi memakai rata-rata", () => {
    const items = [
      { kind: "sasaran" as const, weight: 60, score: 4 },
      { kind: "sasaran" as const, weight: 40, score: 5 },
      { kind: "kompetensi" as const, weight: null, score: 4 },
      { kind: "kompetensi" as const, weight: null, score: 3 },
    ];
    expect(goalScoreOf(items)).toBeCloseTo(4.4);
    expect(competencyScoreOf(items)).toBeCloseTo(3.5);
    expect(finalScoreOf(4.4, 3.5, 60)).toBeCloseTo(4.04);
  });

  it("butir yang belum dinilai membuat nilai kosong", () => {
    expect(goalScoreOf([{ kind: "sasaran", weight: 100, score: null }])).toBeNull();
    expect(competencyScoreOf([])).toBeNull();
    expect(finalScoreOf(null, 4, 60)).toBe(4);
    expect(finalScoreOf(3, null, 60)).toBe(3);
  });

  it("pratinjau sama dengan perhitungan database", () => {
    const items = [
      { id: "g1", kind: "sasaran" as const, weight: 60 },
      { id: "g2", kind: "sasaran" as const, weight: 40 },
      { id: "k1", kind: "kompetensi" as const, weight: null },
    ];
    expect(previewScore(items, { g1: 4, g2: 5, k1: 4 }, 60)).toEqual({
      goal: 4.4,
      competency: 4,
      final: 4.24,
      grade: "B",
    });
    expect(previewScore(items, { g1: 4 }, 60).final).toBeNull();
  });

  it("total bobot mengabaikan isian kosong", () => {
    expect(weightTotal([{ weight: 60 }, { weight: Number.NaN }, { weight: 40 }])).toBe(100);
  });

  it("angka nilai dua desimal gaya Indonesia", () => {
    expect(formatScore(4.2)).toBe("4,20");
    expect(formatScore(null)).toBe("-");
  });
});

describe("alur penilaian", () => {
  it("aksi berikutnya sesuai tahap dan peran", () => {
    expect(actionFor(review({ status: "sasaran", canAppraise: true }), false)).toBe(
      "susun_sasaran",
    );
    expect(actionFor(review({ status: "sasaran", isMine: true }), false)).toBeNull();
    expect(actionFor(review({ status: "penilaian_diri", isMine: true }), false)).toBe("nilai_diri");
    expect(actionFor(review({ status: "penilaian_atasan", canAppraise: true }), false)).toBe(
      "nilai_atasan",
    );
    expect(actionFor(review({ status: "peninjauan_hr" }), true)).toBe("tinjau");
    expect(actionFor(review({ status: "peninjauan_hr", isMine: true }), true)).toBeNull();
    expect(actionFor(review({ status: "selesai", isMine: true }), false)).toBe("setujui");
    expect(
      actionFor(review({ status: "selesai", isMine: true, acknowledgedAt: "2027-07-20" }), false),
    ).toBeNull();
  });

  it("periode yang ditutup tidak punya aksi kecuali persetujuan hasil", () => {
    expect(
      actionFor(review({ cycleStatus: "ditutup", status: "sasaran", canAppraise: true }), true),
    ).toBeNull();
    expect(
      actionFor(review({ cycleStatus: "ditutup", status: "selesai", isMine: true }), false),
    ).toBe("setujui");
  });

  it("keterangan tahap menyebut siapa yang ditunggu", () => {
    expect(waitingOn(review())).toBe("Menunggu sasaran dari Sari Dewi");
    expect(waitingOn(review({ appraiserName: null, status: "penilaian_atasan" }))).toContain(
      "Menunggu nilai dari HR",
    );
    expect(waitingOn(review({ status: "selesai" }))).toBe("Menunggu persetujuan karyawan");
  });

  it("periode bawaan mengikuti semester berjalan", () => {
    expect(semesterOf("2027-03-10")).toEqual({
      name: "Semester 1 2027",
      periodStart: "2027-01-01",
      periodEnd: "2027-06-30",
      selfDue: "2027-07-07",
      managerDue: "2027-07-14",
    });
    expect(semesterOf("2027-12-28")).toMatchObject({
      name: "Semester 2 2027",
      periodEnd: "2027-12-31",
      selfDue: "2028-01-07",
    });
  });
});
