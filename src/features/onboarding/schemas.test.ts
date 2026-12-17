import { describe, expect, it } from "vitest";
import type { AppRole } from "@/config/roles";
import { canToggleTask, managesChecklists } from "./utils";
import {
  cancelChecklistSchema,
  exitInterviewSchema,
  startOffboardingSchema,
  templateSchema,
} from "./schemas";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("templateSchema", () => {
  it("menerima tugas dengan tenggat sebelum hari terakhir", () => {
    const parsed = templateSchema.parse({
      kind: "offboarding",
      title: "Serah terima pekerjaan",
      party: "atasan",
      dueDays: -3,
      description: " ",
    });
    expect(parsed.description).toBeNull();
  });

  it("menolak nama pendek, pihak kosong, dan tenggat di luar batas", () => {
    expect(
      messages(
        templateSchema.safeParse({ kind: "onboarding", title: "ab", party: "", dueDays: 91 }),
      ),
    ).toEqual(
      expect.arrayContaining([
        "Isi nama tugas minimal 3 karakter.",
        "Pilih pihak yang mengerjakan.",
        "Tenggat paling lambat 90 hari setelahnya.",
      ]),
    );
  });
});

describe("skema offboarding", () => {
  it("mewajibkan karyawan, alasan, dan hari terakhir", () => {
    expect(
      messages(startOffboardingSchema.safeParse({ userId: "", reason: "", lastDay: "" })),
    ).toEqual(
      expect.arrayContaining([
        "Pilih karyawan.",
        "Pilih alasan berhenti.",
        "Isi hari kerja terakhir.",
      ]),
    );
  });

  it("mewajibkan alasan, nilai, dan kesediaan kembali di exit interview", () => {
    expect(
      messages(exitInterviewSchema.safeParse({ checklistId: ID, reason: "", rating: Number.NaN })),
    ).toEqual(
      expect.arrayContaining([
        "Pilih alasan utama berhenti.",
        "Pilih nilai 1 sampai 5.",
        "Pilih bersedia atau tidak.",
      ]),
    );
    expect(
      exitInterviewSchema.safeParse({
        checklistId: ID,
        reason: "lokasi",
        rating: 4,
        wouldReturn: true,
      }).success,
    ).toBe(true);
  });

  it("mewajibkan alasan pembatalan", () => {
    expect(messages(cancelChecklistSchema.safeParse({ checklistId: ID, note: " " }))).toContain(
      "Tulis alasan pembatalan.",
    );
  });
});

describe("hak menandai tugas", () => {
  const subject = { userId: ID, managerId: OTHER };
  const viewer = (id: string, roles: AppRole[]) => ({ id, roles });

  it("HR menandai semua tugas kecuali yang otomatis", () => {
    const hr = viewer("33333333-3333-4333-8333-333333333333", ["hr_staff"]);
    expect(managesChecklists(hr.roles)).toBe(true);
    expect(canToggleTask({ party: "keuangan", systemKey: null }, subject, hr)).toBe(true);
    expect(canToggleTask({ party: "it", systemKey: "aset_kembali" }, subject, hr)).toBe(false);
  });

  it("atasan, karyawan, dan keuangan hanya menandai tugas bagiannya", () => {
    expect(
      canToggleTask({ party: "atasan", systemKey: null }, subject, viewer(OTHER, ["site_manager"])),
    ).toBe(true);
    expect(
      canToggleTask({ party: "hr", systemKey: null }, subject, viewer(OTHER, ["site_manager"])),
    ).toBe(false);
    expect(
      canToggleTask({ party: "karyawan", systemKey: null }, subject, viewer(ID, ["marketing"])),
    ).toBe(true);
    expect(
      canToggleTask({ party: "atasan", systemKey: null }, subject, viewer(ID, ["marketing"])),
    ).toBe(false);
    expect(
      canToggleTask({ party: "keuangan", systemKey: null }, subject, viewer(OTHER, ["finance"])),
    ).toBe(true);
    expect(
      canToggleTask({ party: "it", systemKey: null }, subject, viewer(OTHER, ["finance"])),
    ).toBe(false);
  });
});
