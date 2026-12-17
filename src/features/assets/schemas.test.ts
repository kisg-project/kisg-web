import { describe, expect, it } from "vitest";
import { handoverFileName, handoverRows, type HandoverRecord } from "./handover-pdf";
import { assetSchema, assignAssetSchema, disposeAssetSchema, returnAssetSchema } from "./schemas";

const ID = "11111111-1111-4111-8111-111111111111";

const base = {
  name: "Laptop kantor",
  category: "laptop",
  purchaseDate: "2026-01-15",
  purchasePrice: 12_000_000,
  usefulLifeMonths: 48,
  residualValue: 0,
  condition: "baik",
};

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("assetSchema", () => {
  it("menerima aset lengkap dan mengubah teks kosong menjadi null", () => {
    const parsed = assetSchema.parse({ ...base, brand: "  ", serialNumber: "SN-1" });
    expect(parsed.brand).toBeNull();
    expect(parsed.serialNumber).toBe("SN-1");
  });

  it("menolak nilai sisa di atas harga beli", () => {
    expect(messages(assetSchema.safeParse({ ...base, residualValue: 13_000_000 }))).toContain(
      "Nilai sisa tidak boleh melebihi harga beli.",
    );
  });

  it("mewajibkan nomor polisi untuk kendaraan", () => {
    expect(messages(assetSchema.safeParse({ ...base, category: "kendaraan" }))).toContain(
      "Isi nomor polisi kendaraan.",
    );
    expect(
      assetSchema.safeParse({ ...base, category: "kendaraan", plateNumber: "B 1234 KIS" }).success,
    ).toBe(true);
  });

  it("menolak harga kosong dan umur ekonomis nol", () => {
    const result = assetSchema.safeParse({
      ...base,
      purchasePrice: Number.NaN,
      usefulLifeMonths: 0,
    });
    expect(messages(result)).toEqual(
      expect.arrayContaining(["Isi harga beli.", "Umur ekonomis minimal 1 bulan."]),
    );
  });
});

describe("skema serah terima", () => {
  it("menolak penerima kosong dan kondisi rusak saat diserahkan", () => {
    const result = assignAssetSchema.safeParse({ assetId: ID, userId: "", condition: "rusak" });
    expect(messages(result)).toEqual(
      expect.arrayContaining(["Pilih karyawan penerima.", "Pilih kondisi saat diserahkan."]),
    );
  });

  it("menerima pengembalian dengan kondisi rusak", () => {
    expect(returnAssetSchema.safeParse({ assignmentId: ID, condition: "rusak" }).success).toBe(
      true,
    );
  });

  it("mewajibkan nilai jual hanya untuk aset dijual", () => {
    const sold = {
      assetId: ID,
      kind: "dijual",
      disposedOn: "2026-12-01",
      value: null,
      note: "Laku",
    };
    expect(messages(disposeAssetSchema.safeParse(sold))).toContain("Isi nilai jual aset.");
    expect(disposeAssetSchema.safeParse({ ...sold, value: 3_000_000 }).success).toBe(true);
    expect(disposeAssetSchema.safeParse({ ...sold, kind: "hilang" }).success).toBe(true);
    expect(messages(disposeAssetSchema.safeParse({ ...sold, kind: "hilang", note: "" }))).toContain(
      "Tulis alasan pelepasan aset.",
    );
  });
});

describe("berita acara", () => {
  const record: HandoverRecord = {
    number: "BAST-2026-0001",
    assetCode: "AST-2026-0001",
    assetName: "Laptop kantor",
    category: "laptop",
    brandModel: "Lenovo ThinkPad",
    serialNumber: null,
    plateNumber: null,
    holderName: "Rina",
    handedAt: "2026-12-17T02:00:00Z",
    handedByName: "Owner",
    conditionOut: "baik",
    noteOut: "Dengan charger",
    acknowledgedAt: null,
    returnedAt: null,
    receivedByName: null,
    conditionIn: null,
    noteIn: null,
  };

  it("memberi nama file dari nomor berita acara", () => {
    expect(handoverFileName("BAST-2026-0001")).toBe("berita-acara-bast-2026-0001.pdf");
  });

  it("menampilkan baris yang terisi saja dan status konfirmasi", () => {
    const rows = Object.fromEntries(handoverRows(record));
    expect(rows.Aset).toBe("AST-2026-0001 Laptop kantor");
    expect(rows["Merek dan model"]).toBe("Lenovo ThinkPad");
    expect(rows["Nomor seri"]).toBeUndefined();
    expect(rows["Waktu serah"]).toBe("17 Desember 2026, 09.00 WIB");
    expect(rows["Konfirmasi penerima"]).toBe("Belum dikonfirmasi");
  });
});
