import { describe, expect, it } from "vitest";
import { CONTRACT_PLACEHOLDERS } from "@/config/contracts";

const KEYS = CONTRACT_PLACEHOLDERS.map((item) => item.key);
import {
  contractEnded,
  contractMeta,
  contractTooLong,
  contractValues,
  editsContractTemplates,
  fillPlaceholders,
  isOpenContract,
  managesContracts,
  readsContracts,
  unknownPlaceholders,
} from "./utils";

describe("contractTooLong", () => {
  it("menghitung batas bulan dengan akhir bulan yang benar", () => {
    expect(contractTooLong("percobaan", "2027-11-30", "2028-02-28")).toBeNull();
    expect(contractTooLong("percobaan", "2027-11-30", "2028-02-29")).toBe(
      "Masa percobaan paling lama 3 bulan.",
    );
    expect(contractTooLong("magang", "2027-02-28", "2028-02-27")).toBeNull();
  });

  it("tidak membatasi status tanpa batas", () => {
    expect(contractTooLong("harian", "2027-01-01", "2040-01-01")).toBeNull();
  });
});

describe("isi template", () => {
  const values = contractValues({
    fullName: "Budi",
    nip: null,
    positionName: "Staf marketing",
    workLocation: null,
    startsOn: "2027-01-01",
    endsOn: null,
    baseSalary: 5_000_000,
    allowance: 500_000,
    company: "PT Contoh",
  });

  it("mengisi semua penanda yang dikenal", () => {
    expect(Object.keys(values).sort()).toEqual([...KEYS].sort());
    expect(values.nip).toBe("-");
    expect(values.lokasi).toBe("sesuai penugasan perusahaan");
    expect(values.berakhir).toBe("waktu yang ditentukan kemudian");
    expect(fillPlaceholders("{nama} bekerja sebagai {jabatan}.", values)).toBe(
      "Budi bekerja sebagai Staf marketing.",
    );
  });

  it("membiarkan penanda asing dan melaporkannya", () => {
    expect(fillPlaceholders("Bonus {bonus}", values)).toBe("Bonus {bonus}");
    expect(unknownPlaceholders("{nama} {bonus} {bonus} {x}", KEYS)).toEqual(["bonus", "x"]);
  });
});

describe("hak akses dan status", () => {
  it("memisahkan pengelola, pengubah template, dan pembaca", () => {
    expect(managesContracts(["hr_staff"])).toBe(true);
    expect(editsContractTemplates(["hr_staff"])).toBe(false);
    expect(editsContractTemplates(["hr_manager"])).toBe(true);
    expect(readsContracts(["finance"])).toBe(true);
    expect(managesContracts(["finance"])).toBe(false);
    expect(readsContracts(["marketing"])).toBe(false);
  });

  it("menandai kontrak terbuka dan kontrak yang sudah lewat", () => {
    expect(isOpenContract("draf")).toBe(true);
    expect(isOpenContract("berlaku")).toBe(false);
    expect(contractEnded({ status: "berlaku", endsOn: "2027-01-01" }, "2027-01-02")).toBe(true);
    expect(contractEnded({ status: "berlaku", endsOn: null }, "2027-01-02")).toBe(false);
    expect(contractEnded({ status: "diganti", endsOn: "2027-01-01" }, "2027-01-02")).toBe(false);
  });

  it("meringkas kontrak dalam satu baris", () => {
    expect(
      contractMeta({
        number: "PK-2027-0001",
        employmentStatus: "tetap",
        startsOn: "2027-01-01",
        endsOn: null,
      }),
    ).toMatch(/^PK-2027-0001, .+, Mulai /);
    expect(
      contractMeta({
        number: "PK-2027-0002",
        employmentStatus: "kontrak",
        startsOn: "2027-01-01",
        endsOn: "2027-12-31",
      }),
    ).toMatch(/ sampai /);
  });
});
