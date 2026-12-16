import { describe, expect, it } from "vitest";
import { toJakartaDateString } from "@/lib/format";
import {
  effectiveAtFromDate,
  holdUnitSchema,
  priceListSchema,
  unitCode,
  unitSchema,
  unitSettingsSchema,
} from "./schemas";

const PROJECT = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

describe("data unit", () => {
  it("kode unit dari blok dan nomor dalam huruf besar", () => {
    expect(unitCode(" a ", "12b")).toBe("A-12B");
  });

  it("unit valid dengan angka dari isian teks", () => {
    const parsed = unitSchema.parse({
      projectId: PROJECT,
      unitTypeId: null,
      block: "A",
      number: "1",
      landArea: "72",
      buildingArea: "36",
      excessLandArea: "0",
      position: "hook",
      price: "570000000",
    });
    expect(parsed).toMatchObject({
      landArea: 72,
      buildingArea: 36,
      price: 570_000_000,
      position: "hook",
    });
    expect(parsed.cluster).toBeUndefined();
  });

  it("isian wajib dan batas harga ditolak dengan pesan jelas", () => {
    const result = unitSchema.safeParse({
      projectId: PROJECT,
      unitTypeId: null,
      block: "",
      number: "",
      landArea: "0",
      buildingArea: "36",
      excessLandArea: "-1",
      position: "standar",
      price: "1000",
    });
    const messages = result.error?.issues.map((issue) => issue.message) ?? [];
    expect(messages).toEqual(
      expect.arrayContaining([
        "Isi blok.",
        "Isi nomor kavling.",
        "Luas tanah harus lebih dari 0.",
        "Kelebihan tanah tidak boleh minus.",
        "Harga minimal Rp1.000.000.",
      ]),
    );
  });

  it("aturan hold dibatasi 1 sampai 168 jam", () => {
    expect(
      unitSettingsSchema.safeParse({ holdHours: 200, maxHoldsPerPerson: 3 }).error?.issues[0]
        ?.message,
    ).toBe("Lama hold maksimal 168 jam (7 hari).");
    expect(holdUnitSchema.parse({ unitId: PROJECT, note: "  " }).note).toBeUndefined();
  });
});

describe("daftar harga", () => {
  const today = toJakartaDateString(new Date());
  const typeId = "00000000-0000-4000-8000-000000000101";
  const unitId = "00000000-0000-4000-8000-000000000201";
  const valid = {
    projectId: "00000000-0000-4000-8000-000000000001",
    name: "Harga Januari 2027",
    effectiveOn: today,
    hookSurcharge: 20_000_000,
    gardenSurcharge: 15_000_000,
    excessLandPrice: 2_000_000,
    note: "  ",
    items: [
      { unitTypeId: typeId, typeName: "Tipe 36", basePrice: 450_000_000 },
      { unitTypeId: "00000000-0000-4000-8000-000000000102", typeName: "Tipe 45", basePrice: null },
    ],
    overrides: [{ unitId, price: 480_000_000 }],
  };

  it("menerima daftar harga lengkap dan mengosongkan catatan kosong", () => {
    const parsed = priceListSchema.parse(valid);
    expect(parsed.note).toBeUndefined();
    expect(parsed.items[1]?.basePrice).toBeNull();
  });

  it("menolak daftar tanpa harga dasar", () => {
    const result = priceListSchema.safeParse({
      ...valid,
      items: valid.items.map((item) => ({ ...item, basePrice: null })),
    });
    expect(result.error?.issues[0]?.message).toBe("Isi harga dasar minimal satu tipe.");
  });

  it("menolak tanggal mulai yang sudah lewat", () => {
    const result = priceListSchema.safeParse({ ...valid, effectiveOn: "2020-01-01" });
    expect(result.error?.issues[0]?.message).toBe("Tanggal mulai berlaku paling cepat hari ini.");
  });

  it("menolak harga khusus ganda dan harga kosong", () => {
    const duplicate = priceListSchema.safeParse({
      ...valid,
      overrides: [
        { unitId, price: 480_000_000 },
        { unitId, price: 490_000_000 },
      ],
    });
    expect(duplicate.error?.issues[0]?.message).toBe("Unit ini sudah punya harga khusus.");
    const empty = priceListSchema.safeParse({
      ...valid,
      overrides: [{ unitId, price: Number.NaN }],
    });
    expect(empty.error?.issues[0]?.message).toBe("Isi harga khusus.");
    const low = priceListSchema.safeParse({ ...valid, hookSurcharge: -1 });
    expect(low.error?.issues[0]?.message).toBe("Tambahan hook tidak boleh minus.");
  });

  it("tanggal berlaku dimulai pukul 00.00 WIB", () => {
    expect(effectiveAtFromDate("2027-01-05")).toBe("2027-01-05T00:00:00+07:00");
  });
});
