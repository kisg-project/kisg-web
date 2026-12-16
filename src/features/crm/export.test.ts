import { describe, expect, it } from "vitest";
import { filterLeads, leadExport, leadExportSchema } from "./export";
import type { LeadSummary } from "./types";

const ME = "u-1";

function lead(overrides: Partial<LeadSummary>): LeadSummary {
  return {
    id: "l-1",
    fullName: "Budi Santoso",
    phone: "+6281234567890",
    projectName: "Sejahtera Green Village",
    source: "website",
    stage: "baru",
    temperature: null,
    tags: [],
    ownerId: ME,
    ownerName: "Rina",
    slaDueAt: null,
    firstResponseAt: null,
    createdAt: "2026-12-15T03:00:00Z",
    lastActivityAt: "2026-12-15T04:00:00Z",
    ...overrides,
  };
}

const leads = [
  lead({ id: "a", fullName: "Budi", stage: "sudah_survei", temperature: "panas", tags: ["kpr"] }),
  lead({ id: "b", fullName: "Sari", ownerId: null, ownerName: null }),
  lead({ id: "c", fullName: "Joko", ownerId: "u-2", ownerName: "Dodi" }),
];

const all = { view: "semua", query: "", stage: "semua", temperature: "semua" } as const;

describe("filterLeads", () => {
  it("mengikuti tab, tahap, suhu, dan pencarian seperti di layar", () => {
    expect(filterLeads(leads, { ...all, view: "saya" }, ME).map((item) => item.id)).toEqual(["a"]);
    expect(filterLeads(leads, { ...all, view: "antrean" }, ME).map((item) => item.id)).toEqual([
      "b",
    ]);
    expect(filterLeads(leads, { ...all, stage: "sudah_survei" }, ME)).toHaveLength(1);
    expect(filterLeads(leads, { ...all, temperature: "tanpa" }, ME)).toHaveLength(2);
    expect(filterLeads(leads, { ...all, query: "jok" }, ME).map((item) => item.id)).toEqual(["c"]);
  });
});

describe("leadExport", () => {
  it("satu sheet dengan kolom bertipe dan keterangan filter", () => {
    const report = leadExport({
      leads,
      filter: { ...all, stage: "sudah_survei", temperature: "panas", query: "bud" },
      userId: ME,
      generatedAt: "2026-12-16T03:00:00Z",
    });
    expect(report.title).toBe("Daftar lead");
    expect(report.period).toBe(
      'Data per 2026-12-16, Semua lead, tahap Sudah survei, suhu Panas, cari "bud"',
    );
    const [sheet] = report.sheets;
    expect(sheet?.columns.map((column) => column.kind)).toEqual([
      "text",
      "text",
      "text",
      "text",
      "center",
      "center",
      "text",
      "datetime",
      "datetime",
      "datetime",
      "text",
    ]);
    expect(sheet?.rows).toHaveLength(1);
    expect(sheet?.rows[0]?.[0]).toBe("Budi");
    expect(sheet?.rows[0]?.[10]).toBe("kpr");
  });

  it("lead antrean tanpa marketing ditandai Antrean dan tanpa suhu", () => {
    const report = leadExport({
      leads,
      filter: { ...all, view: "antrean", temperature: "tanpa" },
      userId: ME,
      generatedAt: "2026-12-16T03:00:00Z",
    });
    expect(report.period).toContain("Antrean, tanpa suhu");
    expect(report.sheets[0]?.rows[0]?.[6]).toBe("Antrean");
    expect(report.sheets[0]?.rows[0]?.[5]).toBeNull();
    expect(report.sheets[0]?.rows[0]?.[10]).toBeNull();
  });
});

describe("leadExportSchema", () => {
  it("menolak tab dan tahap yang tidak dikenal", () => {
    expect(leadExportSchema.safeParse(all).success).toBe(true);
    expect(leadExportSchema.safeParse({ ...all, view: "lain" }).success).toBe(false);
    expect(leadExportSchema.safeParse({ ...all, stage: "x" }).success).toBe(false);
  });
});
