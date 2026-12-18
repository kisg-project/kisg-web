import { describe, expect, it } from "vitest";
import {
  closeTrainingSchema,
  trainingCertificateSchema,
  trainingParticipantsSchema,
  trainingProgramSchema,
  trainingRequestSchema,
  trainingResultSchema,
} from "./schemas";

const id = "4b0e1f5a-2c3d-4e5f-8a9b-0c1d2e3f4a5b";

const fields = {
  title: "K3 dasar",
  kind: "eksternal" as const,
  organizer: "Lembaga K3",
  location: "",
  startsOn: "2026-12-20",
  endsOn: "2026-12-21",
  cost: 750_000,
};

describe("trainingProgramSchema", () => {
  it("menerima program yang lengkap", () => {
    expect(
      trainingProgramSchema.safeParse({ ...fields, description: "", certificateTypeId: null })
        .success,
    ).toBe(true);
  });

  it("menolak tanggal selesai sebelum mulai", () => {
    const result = trainingProgramSchema.safeParse({
      ...fields,
      endsOn: "2026-12-19",
      description: "",
      certificateTypeId: null,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["endsOn"]);
  });

  it("menolak biaya minus dan tempat satu huruf", () => {
    expect(
      trainingProgramSchema.safeParse({
        ...fields,
        cost: -1,
        description: "",
        certificateTypeId: null,
      }).success,
    ).toBe(false);
    expect(
      trainingProgramSchema.safeParse({
        ...fields,
        location: "A",
        description: "",
        certificateTypeId: null,
      }).success,
    ).toBe(false);
  });
});

describe("trainingRequestSchema", () => {
  it("mewajibkan alasan minimal 10 karakter", () => {
    expect(trainingRequestSchema.safeParse({ ...fields, reason: "Perlu" }).success).toBe(false);
    expect(
      trainingRequestSchema.safeParse({ ...fields, reason: "Wajib untuk pengawas lapangan" })
        .success,
    ).toBe(true);
  });
});

describe("trainingParticipantsSchema", () => {
  it("membatasi jumlah peserta", () => {
    expect(
      trainingParticipantsSchema.safeParse({
        programId: id,
        userIds: Array.from({ length: 201 }, () => id),
      }).success,
    ).toBe(false);
  });
});

describe("trainingResultSchema", () => {
  it("hanya memberi hasil untuk peserta yang hadir", () => {
    expect(
      trainingResultSchema.safeParse({
        participantId: id,
        attendance: "tidak_hadir",
        result: "lulus",
        score: null,
        note: "",
      }).success,
    ).toBe(false);
    expect(
      trainingResultSchema.safeParse({
        participantId: id,
        attendance: "hadir",
        result: "lulus",
        score: 90,
        note: "",
      }).success,
    ).toBe(true);
  });

  it("menolak nilai di atas 100", () => {
    expect(
      trainingResultSchema.safeParse({
        participantId: id,
        attendance: "hadir",
        result: "lulus",
        score: 101,
        note: "",
      }).success,
    ).toBe(false);
  });
});

describe("trainingCertificateSchema", () => {
  it("menolak tanggal berlaku sebelum terbit", () => {
    const base = {
      participantId: id,
      path: "berkas/sertifikat.pdf",
      mimeType: "application/pdf" as const,
      size: 1000,
      number: "",
    };
    expect(
      trainingCertificateSchema.safeParse({
        ...base,
        issuedOn: "2026-12-20",
        expiresOn: "2026-12-01",
      }).success,
    ).toBe(false);
    expect(
      trainingCertificateSchema.safeParse({ ...base, issuedOn: "", expiresOn: "" }).success,
    ).toBe(true);
  });
});

describe("closeTrainingSchema", () => {
  it("mewajibkan alasan saat membatalkan", () => {
    expect(closeTrainingSchema.safeParse({ id, status: "dibatalkan", note: "" }).success).toBe(
      false,
    );
    expect(closeTrainingSchema.safeParse({ id, status: "selesai", note: "" }).success).toBe(true);
  });
});
