import { describe, expect, it } from "vitest";
import {
  announcementState,
  audienceSummary,
  fileSize,
  isoToWibInput,
  readSummary,
  scheduleTooFar,
  wibInputToIso,
} from "./utils";

describe("wibInputToIso dan isoToWibInput", () => {
  it("mengubah jam WIB ke UTC", () => {
    expect(wibInputToIso("2026-12-31T09:30")).toBe("2026-12-31T02:30:00.000Z");
  });

  it("menolak format yang salah", () => {
    expect(wibInputToIso("31-12-2026 09:30")).toBeNull();
    expect(wibInputToIso("")).toBeNull();
  });

  it("mengembalikan isian WIB dari waktu UTC", () => {
    expect(isoToWibInput("2026-12-31T17:05:00.000Z")).toBe("2027-01-01T00:05");
  });
});

describe("scheduleTooFar", () => {
  const now = new Date("2026-12-23T00:00:00Z").getTime();

  it("menerima jadwal dalam 90 hari", () => {
    expect(scheduleTooFar("2027-03-01T08:00", now)).toBe(false);
  });

  it("menolak jadwal lebih dari 90 hari", () => {
    expect(scheduleTooFar("2027-04-01T08:00", now)).toBe(true);
  });
});

describe("announcementState", () => {
  const now = new Date("2026-12-23T00:00:00Z").getTime();

  it("terjadwal kalau belum dikirim dan waktunya belum tiba", () => {
    expect(
      announcementState(
        { publishAt: "2026-12-24T00:00:00Z", notifiedAt: null, withdrawnAt: null },
        now,
      ),
    ).toBe("terjadwal");
  });

  it("tayang kalau waktunya sudah tiba atau sudah dikirim", () => {
    expect(
      announcementState(
        { publishAt: "2026-12-22T00:00:00Z", notifiedAt: null, withdrawnAt: null },
        now,
      ),
    ).toBe("tayang");
    expect(
      announcementState(
        {
          publishAt: "2026-12-24T00:00:00Z",
          notifiedAt: "2026-12-22T00:00:00Z",
          withdrawnAt: null,
        },
        now,
      ),
    ).toBe("tayang");
  });

  it("ditarik selalu menang", () => {
    expect(
      announcementState(
        {
          publishAt: "2026-12-22T00:00:00Z",
          notifiedAt: null,
          withdrawnAt: "2026-12-22T05:00:00Z",
        },
        now,
      ),
    ).toBe("ditarik");
  });
});

describe("audienceSummary", () => {
  const departments = [{ id: "d1", name: "Marketing" }];
  const locations = [{ id: "l1", name: "Kantor Bekasi" }];
  const base = { departmentIds: [], roles: [], locationIds: [] };

  it("meringkas penerima", () => {
    expect(audienceSummary({ ...base, audience: "semua" }, departments, locations)).toBe(
      "Semua karyawan",
    );
    expect(
      audienceSummary(
        { ...base, audience: "departemen", departmentIds: ["d1", "x"] },
        departments,
        locations,
      ),
    ).toBe("Departemen Marketing, Tidak dikenal");
    expect(
      audienceSummary({ ...base, audience: "lokasi", locationIds: ["l1"] }, departments, locations),
    ).toBe("Lokasi Kantor Bekasi");
    expect(
      audienceSummary({ ...base, audience: "role", roles: ["finance"] }, departments, locations),
    ).not.toBe("");
  });
});

describe("readSummary dan fileSize", () => {
  it("menulis jumlah pembaca", () => {
    expect(readSummary(3, 12)).toBe("Dibaca 3 dari 12");
  });

  it("menulis ukuran berkas", () => {
    expect(fileSize(200)).toBe("1 KB");
    expect(fileSize(300 * 1024)).toBe("300 KB");
    expect(fileSize(2.5 * 1024 * 1024)).toBe("2,5 MB");
  });
});
