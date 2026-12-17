import { describe, expect, it } from "vitest";
import { offerLetterFileName, offerLetterRows } from "./offer-pdf";
import {
  interviewSchema,
  moveApplicationSchema,
  offerSchema,
  scoreInterviewSchema,
} from "./schemas";

const id = "7b0c6a3e-4f1d-4a3b-9c2e-1d2f3a4b5c6d";

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("moveApplicationSchema", () => {
  it("menerima tahap manual dan mengosongkan catatan", () => {
    expect(
      moveApplicationSchema.parse({
        applicationId: id,
        status: "diproses",
        note: "  ",
        sendEmail: false,
      }),
    ).toEqual({ applicationId: id, status: "diproses", note: null, sendEmail: false });
  });

  it("menolak tahap otomatis dan penolakan tanpa alasan", () => {
    expect(
      moveApplicationSchema.safeParse({ applicationId: id, status: "diterima", sendEmail: false })
        .success,
    ).toBe(false);
    expect(
      messages(
        moveApplicationSchema.safeParse({ applicationId: id, status: "ditolak", sendEmail: true }),
      ),
    ).toEqual(["Tulis alasan penolakan."]);
  });
});

describe("interviewSchema", () => {
  const base = {
    applicationId: id,
    date: "2026-12-20",
    time: "09:30",
    durationMinutes: 60,
    mode: "online",
    location: "https://meet.example/abc",
    interviewerId: id,
    sendEmail: true,
  };

  it("menggabungkan tanggal dan jam WIB", () => {
    expect(interviewSchema.parse(base).scheduledAt).toBe("2026-12-20T09:30:00+07:00");
  });

  it("menolak isian kosong per field", () => {
    expect(
      messages(
        interviewSchema.safeParse({
          ...base,
          date: "",
          time: "",
          mode: "",
          location: "",
          interviewerId: "",
        }),
      ),
    ).toEqual([
      "Isi tanggal wawancara.",
      "Isi jam wawancara.",
      "Pilih cara wawancara.",
      "Isi alamat atau tautan wawancara.",
      "Pilih pewawancara.",
    ]);
  });
});

describe("scoreInterviewSchema", () => {
  it("meminta nilai dan hasil", () => {
    expect(
      messages(scoreInterviewSchema.safeParse({ interviewId: id, score: Number.NaN, result: "" })),
    ).toEqual(["Pilih nilai.", "Pilih hasil wawancara."]);
  });
});

describe("offerSchema", () => {
  const base = {
    applicationId: id,
    positionTitle: "Staf marketing",
    department: "",
    employmentStatus: "kontrak",
    startOn: "2027-01-04",
    endsOn: "2028-01-03",
    monthlySalary: 5_500_000,
    validUntil: "2026-12-24",
    notes: "",
    sendEmail: true,
  };

  it("kontrak wajib tanggal berakhir setelah mulai", () => {
    expect(offerSchema.parse(base).endsOn).toBe("2028-01-03");
    expect(messages(offerSchema.safeParse({ ...base, endsOn: "" }))).toEqual([
      "Isi tanggal berakhir.",
    ]);
    expect(messages(offerSchema.safeParse({ ...base, endsOn: "2027-01-01" }))).toEqual([
      "Tanggal berakhir harus setelah tanggal mulai.",
    ]);
  });

  it("karyawan tetap tanpa tanggal berakhir", () => {
    expect(messages(offerSchema.safeParse({ ...base, employmentStatus: "tetap" }))).toEqual([
      "Karyawan tetap tidak punya tanggal berakhir.",
    ]);
    expect(offerSchema.parse({ ...base, employmentStatus: "tetap", endsOn: "" }).endsOn).toBeNull();
  });
});

describe("offer letter", () => {
  it("nama file dan baris rincian", () => {
    expect(offerLetterFileName("OL-2026-0007")).toBe("offering-letter-ol-2026-0007.pdf");
    const rows = offerLetterRows({
      number: "OL-2026-0007",
      candidateName: "Budi",
      positionTitle: "Staf marketing",
      department: null,
      employmentStatus: "tetap",
      startOn: "2027-01-04",
      endsOn: null,
      monthlySalary: 5_500_000,
      validUntil: "2026-12-24",
      notes: null,
      issuedAt: "2026-12-17T03:00:00Z",
    });
    expect(rows.map(([label]) => label)).not.toContain("Departemen");
    expect(rows.map(([label]) => label)).not.toContain("Berakhir");
    expect(rows.find(([label]) => label === "Gaji pokok per bulan")?.[1]).toMatch(/5\.500\.000/);
  });
});
