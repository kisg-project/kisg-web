import { describe, expect, it } from "vitest";
import { formatArea, mapsUrl } from "./area";

describe("formatArea", () => {
  it("menyusun kelurahan, kecamatan, kota", () => {
    expect(
      formatArea({
        village: "Harapan Baru",
        city_district: "Bekasi Utara",
        city: "Kota Bekasi",
        state: "Jawa Barat",
      }),
    ).toBe("Harapan Baru, Bekasi Utara, Kota Bekasi");
  });

  it("memakai kabupaten dan membuang nama yang sama", () => {
    expect(formatArea({ suburb: "Tambun", district: "Tambun", county: "Kabupaten Bekasi" })).toBe(
      "Tambun, Kabupaten Bekasi",
    );
  });

  it("jatuh ke provinsi atau kosong", () => {
    expect(formatArea({ state: "Jawa Barat" })).toBe("Jawa Barat");
    expect(formatArea({})).toBeNull();
  });
});

describe("mapsUrl", () => {
  it("membuat tautan peta dari koordinat", () => {
    expect(mapsUrl(-6.2, 107.05)).toBe(
      "https://www.google.com/maps/search/?api=1&query=-6.2,107.05",
    );
  });
});
