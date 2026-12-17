import { describe, expect, it } from "vitest";
import {
  cardVerificationSchema,
  employeeDocumentDetailsSchema,
  employeeDocumentSchema,
  employmentSchema,
  familyMemberSchema,
  personalSchema,
  rfidSchema,
  sensitiveSchema,
} from "./schemas";

const userId = "7b0c6a3e-4f1d-4a3b-9c2e-1d2f3a4b5c6d";
const managerId = "8c1d7b4f-5a2e-4b4c-8d3f-2e3a4b5c6d7e";

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? [] : (result.error?.issues.map((issue) => issue.message) ?? []);
}

describe("employmentSchema", () => {
  const base = {
    userId,
    employmentStatus: "tetap",
    joinedOn: "2026-01-05",
    endsOn: "",
    workLocationId: null,
    managerId: null,
  };

  it("status tetap tanpa tanggal berakhir, tanggal berakhir dibuang", () => {
    const parsed = employmentSchema.parse({ ...base, endsOn: "2027-01-01" });
    expect(parsed.endsOn).toBeNull();
  });

  it("kontrak, percobaan, dan magang wajib tanggal berakhir", () => {
    for (const status of ["kontrak", "percobaan", "magang"]) {
      expect(messages(employmentSchema.safeParse({ ...base, employmentStatus: status }))).toContain(
        "Isi tanggal berakhir.",
      );
    }
    expect(employmentSchema.safeParse({ ...base, employmentStatus: "harian" }).success).toBe(true);
  });

  it("tanggal berakhir tidak boleh sebelum tanggal masuk", () => {
    const result = employmentSchema.safeParse({
      ...base,
      employmentStatus: "kontrak",
      endsOn: "2025-12-31",
    });
    expect(messages(result)).toContain("Tanggal berakhir tidak boleh sebelum tanggal masuk.");
  });

  it("atasan tidak boleh diri sendiri", () => {
    expect(messages(employmentSchema.safeParse({ ...base, managerId: userId }))).toContain(
      "Atasan tidak boleh diri sendiri.",
    );
    expect(employmentSchema.safeParse({ ...base, managerId }).success).toBe(true);
  });

  it("tanggal masuk wajib", () => {
    expect(messages(employmentSchema.safeParse({ ...base, joinedOn: "" }))).toContain(
      "Isi tanggal masuk.",
    );
  });
});

describe("personalSchema", () => {
  it("isian kosong menjadi null", () => {
    const parsed = personalSchema.parse({
      userId,
      birthPlace: " ",
      gender: "",
      graduationYear: "",
    });
    expect(parsed.birthPlace).toBeNull();
    expect(parsed.gender).toBeNull();
    expect(parsed.graduationYear).toBeNull();
    expect(parsed.emergencyPhone).toBeNull();
  });

  it("nomor HP kontak darurat dinormalisasi ke E.164", () => {
    const parsed = personalSchema.parse({ userId, emergencyPhone: "0812 3456 7890" });
    expect(parsed.emergencyPhone).toBe("+6281234567890");
    expect(messages(personalSchema.safeParse({ userId, emergencyPhone: "123" }))).toContain(
      "Nomor HP kontak darurat tidak valid.",
    );
  });

  it("tahun lulus dan tanggal lahir di luar batas ditolak", () => {
    expect(messages(personalSchema.safeParse({ userId, graduationYear: "1900" }))).toContain(
      "Tahun lulus minimal 1950.",
    );
    expect(personalSchema.parse({ userId, graduationYear: "2018" }).graduationYear).toBe(2018);
    expect(messages(personalSchema.safeParse({ userId, birthDate: "2999-01-01" }))).toContain(
      "Tanggal lahir tidak valid.",
    );
  });
});

describe("familyMemberSchema", () => {
  it("nama dan hubungan wajib", () => {
    const result = familyMemberSchema.safeParse({
      userId,
      fullName: "A",
      relation: "teman",
      isDependent: false,
    });
    expect(messages(result)).toEqual(
      expect.arrayContaining(["Isi nama anggota keluarga.", "Pilih hubungan keluarga."]),
    );
    const parsed = familyMemberSchema.parse({
      userId,
      fullName: "Rafa Putra",
      relation: "anak",
      birthDate: "",
      isDependent: true,
    });
    expect(parsed.birthDate).toBeNull();
  });
});

describe("sensitiveSchema", () => {
  it("angka dibersihkan dari spasi, titik, dan strip", () => {
    const parsed = sensitiveSchema.parse({
      userId,
      nik: "3275 0112 3456 7890",
      npwp: "01.234.567.8-901.000",
      bankAccountNumber: "123-456-7890",
      bpjsKesehatan: "0001 2345 6789 0",
      bpjsKetenagakerjaan: "",
    });
    expect(parsed).toMatchObject({
      nik: "3275011234567890",
      npwp: "012345678901000",
      bankAccountNumber: "1234567890",
      bpjsKesehatan: "0001234567890",
      bpjsKetenagakerjaan: null,
    });
  });

  it("panjang angka yang salah ditolak dengan pesan jelas", () => {
    const result = sensitiveSchema.safeParse({
      userId,
      nik: "12345",
      npwp: "123",
      bankAccountNumber: "12",
      bpjsKesehatan: "1",
      bpjsKetenagakerjaan: "1",
    });
    expect(messages(result)).toEqual([
      "NIK harus 16 angka.",
      "NPWP harus 15 atau 16 angka.",
      "Nomor rekening harus 6 sampai 20 angka.",
      "Nomor BPJS Kesehatan harus 13 angka.",
      "Nomor BPJS Ketenagakerjaan harus 8 sampai 16 angka.",
    ]);
  });
});

describe("employeeDocumentSchema", () => {
  const base = {
    userId,
    kind: "ktp",
    path: `${userId}/a.jpg`,
    mimeType: "image/jpeg",
    size: 1024,
  };

  it("isian opsional kosong menjadi null", () => {
    const parsed = employeeDocumentSchema.parse({ ...base, note: "", expiresOn: "" });
    expect(parsed).toMatchObject({ note: null, documentNumber: null, expiresOn: null });
  });

  it("jenis lainnya wajib nama, berkas wajib di folder pemilik", () => {
    const result = employeeDocumentSchema.safeParse({
      ...base,
      kind: "lainnya",
      path: `${managerId}/a.jpg`,
    });
    expect(messages(result)).toEqual(
      expect.arrayContaining(["Tulis nama dokumen.", "Berkas tidak dikenal. Unggah ulang."]),
    );
  });

  it("tanggal berlaku tidak boleh sebelum tanggal terbit, ukuran maksimal 5 MB", () => {
    const result = employeeDocumentSchema.safeParse({
      ...base,
      issuedOn: "2026-12-01",
      expiresOn: "2026-11-01",
      size: 6 * 1024 * 1024,
    });
    expect(messages(result)).toEqual(
      expect.arrayContaining([
        "Tanggal berlaku tidak boleh sebelum tanggal terbit.",
        "Ukuran berkas maksimal 5 MB.",
      ]),
    );
  });
});

describe("employeeDocumentDetailsSchema", () => {
  it("dokumen lain tetap wajib nama saat diubah", () => {
    const id = managerId;
    expect(
      messages(employeeDocumentDetailsSchema.safeParse({ id, isOther: true, note: " " })),
    ).toContain("Tulis nama dokumen.");
    expect(
      employeeDocumentDetailsSchema.safeParse({ id, isOther: false, documentNumber: "A-1" })
        .success,
    ).toBe(true);
  });
});

describe("rfidSchema", () => {
  it("menormalkan UID RFID ke heksadesimal huruf besar", () => {
    expect(rfidSchema.parse({ userId, rfidUid: "04:a1:b2:c3" }).rfidUid).toBe("04A1B2C3");
  });

  it("mengosongkan UID RFID", () => {
    expect(rfidSchema.parse({ userId, rfidUid: "  " }).rfidUid).toBeNull();
  });

  it("menolak UID yang bukan heksadesimal atau terlalu pendek", () => {
    expect(rfidSchema.safeParse({ userId, rfidUid: "XYZ12345" }).success).toBe(false);
    expect(rfidSchema.safeParse({ userId, rfidUid: "04A1B2" }).success).toBe(false);
  });
});

describe("cardVerificationSchema", () => {
  it("membaca hasil verifikasi dengan jabatan utama", () => {
    expect(
      cardVerificationSchema.parse({
        full_name: "Nama Karyawan",
        nip: "KIS-2026-0001",
        active: true,
        issued_at: "2026-12-17T01:00:00+00:00",
        position: { title: "Marketing", department: "Marketing" },
      }),
    ).toEqual({
      fullName: "Nama Karyawan",
      nip: "KIS-2026-0001",
      active: true,
      issuedAt: "2026-12-17T01:00:00+00:00",
      position: { title: "Marketing", department: "Marketing" },
    });
  });

  it("menerima karyawan tanpa jabatan", () => {
    expect(
      cardVerificationSchema.parse({
        full_name: "Nama Karyawan",
        nip: "KIS-2026-0002",
        active: false,
        issued_at: "2026-12-17T01:00:00+00:00",
        position: null,
      }).position,
    ).toBeNull();
  });
});
