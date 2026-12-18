import { describe, expect, it } from "vitest";
import type { EmploymentChange } from "./types";
import { changeMeta, changeRows, changeTitle, isOpenChange, salaryDelta } from "./utils";

const change: EmploymentChange = {
  id: "a",
  number: "SK-2027-0001",
  userId: "u",
  fullName: "Budi",
  nip: "KIS-0001",
  kind: "promosi",
  status: "terjadwal",
  effectiveOn: "2027-02-01",
  reason: "Kinerja baik",
  note: null,
  changePosition: true,
  changeLocation: false,
  changeManager: true,
  changeSalary: true,
  fromPosition: "Marketing",
  toPosition: "Supervisor marketing",
  fromLocation: null,
  toLocation: null,
  fromManager: null,
  toManager: "Sari",
  fromBaseSalary: 5_000_000,
  fromAllowance: 500_000,
  toBaseSalary: 6_500_000,
  toAllowance: 750_000,
  toPositionId: "p",
  toLocationId: null,
  toManagerId: "m",
  submittedByName: "HR",
  decisionNote: null,
  cancelNote: null,
  companyStamp: null,
};

describe("changeRows", () => {
  it("hanya menampilkan bagian yang berubah", () => {
    const rows = changeRows(change);
    expect(rows.map((row) => row.label)).toEqual([
      "Jabatan",
      "Atasan langsung",
      "Gaji pokok",
      "Tunjangan tetap",
    ]);
    expect(rows[1]).toEqual({ label: "Atasan langsung", from: "-", to: "Sari" });
    expect(rows[2]?.to).toBe("Rp 6.500.000");
  });
});

describe("salaryDelta", () => {
  it("menghitung persen kenaikan dan penurunan", () => {
    expect(salaryDelta(5_000_000, 6_500_000)).toBe("naik 30%");
    expect(salaryDelta(6_000_000, 5_700_000)).toBe("turun 5%");
    expect(salaryDelta(3_000_000, 3_100_000)).toBe("naik 3,3%");
  });

  it("kosong bila tidak ada pembanding atau tidak berubah", () => {
    expect(salaryDelta(null, 1)).toBeNull();
    expect(salaryDelta(0, 1)).toBeNull();
    expect(salaryDelta(5, 5)).toBeNull();
  });
});

describe("label mutasi", () => {
  it("judul, ringkasan, dan status terbuka", () => {
    expect(changeTitle(change)).toBe("Surat Keputusan Promosi");
    expect(changeMeta(change)).toBe("SK-2027-0001, Promosi, berlaku 1 Februari 2027");
    expect(isOpenChange("terjadwal")).toBe(true);
    expect(isOpenChange("berlaku")).toBe(false);
  });
});
