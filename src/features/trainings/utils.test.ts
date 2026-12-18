import { describe, expect, it } from "vitest";
import type { TrainingParticipant, TrainingProgram } from "./types";
import {
  attendanceSummary,
  parseRupiah,
  parseScore,
  totalCost,
  trainingDates,
  trainingGroup,
} from "./utils";

const participant = (attendance: TrainingParticipant["attendance"]): TrainingParticipant => ({
  id: crypto.randomUUID(),
  programId: "p",
  userId: crypto.randomUUID(),
  fullName: "Peserta",
  attendance,
  result: null,
  score: null,
  note: null,
  certificateDocumentId: null,
});

const program = (overrides: Partial<TrainingProgram> = {}): TrainingProgram => ({
  id: "p",
  title: "K3 dasar",
  kind: "eksternal",
  organizer: "Lembaga K3",
  location: null,
  startsOn: "2026-12-20",
  endsOn: "2026-12-21",
  costPerPerson: 750_000,
  description: null,
  certificateTypeId: null,
  certificateTypeName: null,
  status: "terjadwal",
  statusNote: null,
  requestId: null,
  participants: [],
  ...overrides,
});

describe("trainingDates", () => {
  it("menampilkan satu tanggal kalau mulai dan selesai sama", () => {
    expect(trainingDates({ startsOn: "2026-12-20", endsOn: "2026-12-20" })).not.toContain("sampai");
  });

  it("menampilkan rentang kalau berbeda hari", () => {
    expect(trainingDates({ startsOn: "2026-12-20", endsOn: "2026-12-21" })).toContain("sampai");
  });
});

describe("trainingGroup", () => {
  it("mengelompokkan menurut status dan tanggal", () => {
    expect(trainingGroup(program(), "2026-12-19")).toBe("akan_datang");
    expect(trainingGroup(program(), "2026-12-20")).toBe("berjalan");
    expect(trainingGroup(program({ status: "selesai" }), "2026-12-19")).toBe("riwayat");
    expect(trainingGroup(program({ status: "dibatalkan" }), "2026-12-30")).toBe("riwayat");
  });
});

describe("attendanceSummary", () => {
  it("menangani daftar kosong, belum dicatat, dan sebagian hadir", () => {
    expect(attendanceSummary([])).toBe("Belum ada peserta");
    expect(attendanceSummary([participant("terdaftar"), participant("terdaftar")])).toBe(
      "2 peserta",
    );
    expect(
      attendanceSummary([
        participant("hadir"),
        participant("tidak_hadir"),
        participant("terdaftar"),
      ]),
    ).toBe("1 dari 3 hadir");
  });
});

describe("totalCost", () => {
  it("mengalikan biaya per orang dengan jumlah peserta", () => {
    expect(totalCost(program())).toBe(0);
    expect(totalCost(program({ participants: [participant("hadir"), participant("hadir")] }))).toBe(
      1_500_000,
    );
  });
});

describe("parseRupiah dan parseScore", () => {
  it("membaca angka dari teks isian", () => {
    expect(parseRupiah("Rp 1.250.000")).toBe(1_250_000);
    expect(parseRupiah("")).toBe(0);
    expect(parseScore("")).toBeNull();
    expect(parseScore(" 87,5 ")).toBe(87.5);
  });
});
