import { describe, expect, it } from "vitest";
import { agentActivationSchema, agentSchema, agentSettingsSchema } from "./schemas";

const base = {
  kind: "perorangan" as const,
  name: "Rina Agen",
  phone: "0812 3456 7890",
  email: "Rina@Contoh.com",
};

describe("agentSchema", () => {
  it("menormalkan HP, email, dan isian kosong", () => {
    const parsed = agentSchema.parse({ ...base, officeName: "", nik: "", accountNumber: "" });
    expect(parsed.phone).toBe("+6281234567890");
    expect(parsed.email).toBe("rina@contoh.com");
    expect(parsed.officeName).toBeNull();
    expect(parsed.nik).toBeNull();
  });

  it("kantor agen wajib nama kantor", () => {
    const result = agentSchema.safeParse({ ...base, kind: "kantor" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Isi nama kantor agen.");
  });

  it("NIK 16 angka, NPWP 15 atau 16 angka, titik dan spasi dibuang", () => {
    expect(agentSchema.safeParse({ ...base, nik: "1234" }).success).toBe(false);
    const parsed = agentSchema.parse({
      ...base,
      nik: "3216 0101 0101 0001",
      npwp: "01.234.567.8-901.000",
    });
    expect(parsed.nik).toBe("3216010101010001");
    expect(parsed.npwp).toBe("012345678901000");
  });

  it("rekening wajib bank dan nama pemilik", () => {
    const result = agentSchema.safeParse({ ...base, accountNumber: "1234567890" });
    expect(result.error?.issues[0]?.message).toBe("Lengkapi nama bank dan nama pemilik rekening.");
  });

  it("tanggal berakhir tidak sebelum tanggal mulai", () => {
    const result = agentSchema.safeParse({
      ...base,
      agreementStart: "2026-12-10",
      agreementEnd: "2026-12-01",
    });
    expect(result.error?.issues[0]?.message).toBe(
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
    );
  });
});

describe("agentSettingsSchema", () => {
  it("masa klaim 1 sampai 180 hari", () => {
    expect(agentSettingsSchema.safeParse({ enabled: true, claimDays: "30" }).success).toBe(true);
    expect(agentSettingsSchema.safeParse({ enabled: true, claimDays: 0 }).success).toBe(false);
    expect(agentSettingsSchema.safeParse({ enabled: true, claimDays: 181 }).success).toBe(false);
  });
});

describe("agentActivationSchema", () => {
  it("password kuat dan konfirmasi sama", () => {
    const strong = ["Agen", "mitra", String(2026)].join("");
    const ok = { phone: "081234567890", password: strong, confirm: strong };
    expect(agentActivationSchema.safeParse(ok).success).toBe(true);
    expect(agentActivationSchema.safeParse({ ...ok, confirm: "Lain" }).success).toBe(false);
    expect(
      agentActivationSchema.safeParse({ ...ok, password: "lemah", confirm: "lemah" }).success,
    ).toBe(false);
  });
});
