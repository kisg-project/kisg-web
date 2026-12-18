import { describe, expect, it } from "vitest";
import { toJakartaDateString } from "@/lib/format";
import {
  cancelWarningSchema,
  evidenceSchema,
  refuseWarningSchema,
  revokeWarningSchema,
  signWarningSchema,
  warningSchema,
} from "./schemas";

const USER = "8a3c1c52-3f0f-4a61-9a43-3c0d5b1f2a10";
const FILE = "1b2c3d4e-5f60-4718-8a9b-0c1d2e3f4a5b";
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => toJakartaDateString(new Date(Date.now() - days * DAY));
const proof = { path: `${USER}/${FILE}.pdf`, mime: "application/pdf" as const, size: 2048 };
const base = {
  userId: USER,
  level: "sp1" as const,
  violation: "Terlambat 5 kali",
  chronology: "Terlambat lebih dari 30 menit pada 5 hari kerja berturut-turut.",
  incidentOn: daysAgo(3),
  evidence: [],
  keep: [],
};

const issues = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => result.error?.issues.map((item) => `${item.path.join(".")}: ${item.message}`) ?? [];

describe("warningSchema", () => {
  it("menerima surat lengkap dan merapikan teks", () => {
    const result = warningSchema.parse({
      ...base,
      violation: "  Terlambat 5 kali  ",
      evidence: [proof],
    });
    expect(result.violation).toBe("Terlambat 5 kali");
    expect(result.evidence).toHaveLength(1);
  });

  it("menolak tanggal kejadian di masa depan atau lebih dari setahun", () => {
    const message =
      "incidentOn: Tanggal kejadian paling lama setahun lalu dan tidak boleh di masa depan.";
    expect(issues(warningSchema.safeParse({ ...base, incidentOn: daysAgo(-2) }))).toEqual([
      message,
    ]);
    expect(issues(warningSchema.safeParse({ ...base, incidentOn: daysAgo(400) }))).toEqual([
      message,
    ]);
    expect(warningSchema.safeParse({ ...base, incidentOn: daysAgo(0) }).success).toBe(true);
  });

  it("membatasi bukti baru dan lama paling banyak 5 berkas", () => {
    const keep = Array.from({ length: 4 }, () => FILE);
    expect(issues(warningSchema.safeParse({ ...base, keep, evidence: [proof, proof] }))).toEqual([
      "evidence: Bukti paling banyak 5 berkas.",
    ]);
    expect(warningSchema.safeParse({ ...base, keep, evidence: [proof] }).success).toBe(true);
  });

  it("mewajibkan pelanggaran dan kronologi yang jelas", () => {
    expect(issues(warningSchema.safeParse({ ...base, chronology: "Singkat" }))).toEqual([
      "chronology: Tulis kronologi minimal 10 karakter.",
    ]);
    expect(issues(warningSchema.safeParse({ ...base, violation: "abc" }))).toEqual([
      "violation: Tulis pelanggaran minimal 5 karakter.",
    ]);
  });
});

describe("evidenceSchema", () => {
  it("hanya menerima berkas yang sudah diunggah lewat portal", () => {
    expect(evidenceSchema.safeParse(proof).success).toBe(true);
    expect(evidenceSchema.safeParse({ ...proof, path: "lain/rahasia.pdf" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ ...proof, mime: "image/png" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ ...proof, size: 6 * 1024 * 1024 }).success).toBe(false);
  });
});

describe("aksi surat peringatan", () => {
  it("mewajibkan alasan untuk batal, cabut, dan tolak tanda tangan", () => {
    for (const schema of [cancelWarningSchema, revokeWarningSchema, refuseWarningSchema]) {
      expect(schema.safeParse({ id: FILE, note: "ok" }).success).toBe(false);
      expect(schema.safeParse({ id: FILE, note: "Salah karyawan" }).success).toBe(true);
    }
  });

  it("tanda terima menerima tanggapan opsional", () => {
    const sign = { id: FILE, method: "cadangan" as const, password: "rahasia" };
    expect(signWarningSchema.parse({ ...sign, reply: "  " }).reply).toBeUndefined();
    expect(signWarningSchema.parse({ ...sign, reply: "Saya keberatan." }).reply).toBe(
      "Saya keberatan.",
    );
    expect(issues(signWarningSchema.safeParse({ id: FILE, method: "cadangan" }))).toEqual([
      "password: Masukkan password akun Anda.",
    ]);
  });
});
