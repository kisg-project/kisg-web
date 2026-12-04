import { describe, expect, it } from "vitest";
import { holdUnitSchema, unitCode, unitSchema, unitSettingsSchema } from "./schemas";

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
