import { describe, expect, it } from "vitest";
import { salesPayPayoutSchema, salesSchemeSchema, salesSchemeTitle } from "./schemas";

const base = {
  role: "marketing",
  projectId: null,
  unitTypeId: null,
  basis: "persen",
  rate: "2,5",
  amount: "",
  firstShare: "50",
  firstTriggerPercent: "10",
  note: "",
} as const;

function messages(input: unknown): string[] {
  const result = salesSchemeSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("salesSchemeSchema", () => {
  it("membaca persen berkoma dan porsi termin", () => {
    expect(salesSchemeSchema.parse(base)).toMatchObject({
      rate: 2.5,
      firstShare: 50,
      firstTriggerPercent: 10,
      note: null,
    });
  });

  it("membaca nominal bertitik ribuan", () => {
    expect(
      salesSchemeSchema.parse({ ...base, basis: "nominal", rate: "", amount: "1.500.000" }),
    ).toMatchObject({ amount: 1_500_000 });
  });

  it("menolak persen kosong, nominal kecil, dan tipe tanpa proyek", () => {
    expect(messages({ ...base, rate: "" })).toContain("Isi persen komisi, 0,01 sampai 20.");
    expect(messages({ ...base, basis: "nominal", rate: "", amount: "50000" })).toContain(
      "Isi nominal komisi, Rp 100.000 sampai Rp 1.000.000.000.",
    );
    expect(messages({ ...base, unitTypeId: "00000000-0000-4000-8000-000000000001" })).toContain(
      "Pilih proyek dulu sebelum tipe.",
    );
  });

  it("menolak porsi dan batas di luar rentang", () => {
    expect(messages({ ...base, firstShare: "120" })).toContain(
      "Porsi termin uang muka 0 sampai 100%.",
    );
    expect(messages({ ...base, firstTriggerPercent: "0" })).toContain(
      "Batas pembayaran konsumen 1 sampai 100%.",
    );
  });
});

describe("salesPayPayoutSchema", () => {
  it("wajib tanggal dan bukti", () => {
    const result = salesPayPayoutSchema.safeParse({
      payoutId: "00000000-0000-4000-8000-000000000002",
      paidOn: "",
      transferRef: "",
      proofPath: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Isi tanggal transfer.",
      "Unggah bukti transfer dulu.",
    ]);
  });
});

describe("salesSchemeTitle", () => {
  it("menyebut peran, proyek, dan tipe", () => {
    expect(salesSchemeTitle({ role: "marketing", projectName: "Green", unitTypeName: "36" })).toBe(
      "Marketing, Green, tipe 36",
    );
    expect(salesSchemeTitle({ role: "manajer", projectName: null, unitTypeName: null })).toMatch(
      /, semua proyek$/,
    );
  });
});
