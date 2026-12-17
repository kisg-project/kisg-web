import { describe, expect, it } from "vitest";
import { projectAssignmentSchema, teamMemberSchema, teamSchema } from "./schemas";

const id = "7b0c6a3e-4f1d-4a3b-9c2e-1d2f3a4b5c6d";

describe("teamSchema", () => {
  it("merapikan nama dan mengosongkan ketua", () => {
    expect(teamSchema.parse({ name: "  Tim Barat  ", kind: "marketing", leaderId: "" })).toEqual({
      id: null,
      name: "Tim Barat",
      kind: "marketing",
      leaderId: null,
    });
  });

  it("menolak nama pendek dan jenis kosong", () => {
    const result = teamSchema.safeParse({ name: "A", kind: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Nama tim minimal 2 karakter.",
      "Pilih jenis tim.",
    ]);
  });
});

describe("teamMemberSchema", () => {
  it("wajib memilih karyawan", () => {
    const result = teamMemberSchema.safeParse({ teamId: id, userId: "", receivesLeads: true });
    expect(result.error?.issues[0]?.message).toBe("Pilih karyawan.");
  });
});

describe("projectAssignmentSchema", () => {
  it("menerima peran proyek yang dikenal", () => {
    expect(projectAssignmentSchema.parse({ projectId: id, userId: id, role: "manager" }).role).toBe(
      "manager",
    );
  });

  it("menolak peran kosong", () => {
    const result = projectAssignmentSchema.safeParse({ projectId: id, userId: id, role: "" });
    expect(result.error?.issues[0]?.message).toBe("Pilih peran di proyek.");
  });
});
