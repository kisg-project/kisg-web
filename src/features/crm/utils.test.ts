import { describe, expect, it } from "vitest";
import { changeStageSchema, leadLabelsSchema } from "./schemas";
import type { LeadSummary, WaTemplate } from "./types";
import {
  fillTemplate,
  leadsForView,
  lostReasonText,
  matchesLead,
  matchesTemperature,
  parseTags,
  slaState,
  templatesForStage,
  whatsAppLink,
} from "./utils";

const base: LeadSummary = {
  id: "a",
  fullName: "Budi Santoso",
  phone: "+6281234567890",
  projectName: "Sejahtera Green Village",
  source: "website",
  stage: "baru",
  temperature: null,
  tags: ["kpr", "rumah pertama"],
  ownerId: "m1",
  ownerName: "Marketing Satu",
  slaDueAt: "2026-11-23T03:30:00Z",
  firstResponseAt: null,
  createdAt: "2026-11-23T03:00:00Z",
  lastActivityAt: "2026-11-23T03:00:00Z",
};

describe("slaState", () => {
  it("menghitung sisa menit sebelum batas respons", () => {
    expect(slaState(base, new Date("2026-11-23T03:10:30Z"))).toEqual({
      kind: "berjalan",
      minutesLeft: 19,
      dueAt: base.slaDueAt,
    });
  });

  it("menandai lewat batas", () => {
    expect(slaState(base, new Date("2026-11-23T03:31:00Z")).kind).toBe("lewat");
  });

  it("selesai setelah respons pertama, tanpa batas di antrean", () => {
    expect(slaState({ ...base, firstResponseAt: "2026-11-23T03:05:00Z" }, new Date()).kind).toBe(
      "selesai",
    );
    expect(slaState({ ...base, ownerId: null, slaDueAt: null }, new Date()).kind).toBe("tanpa");
  });
});

describe("leadsForView", () => {
  const leads = [base, { ...base, id: "b", ownerId: null }, { ...base, id: "c", ownerId: "m2" }];

  it("memisahkan lead saya, antrean, dan semua", () => {
    expect(leadsForView(leads, "saya", "m1").map((lead) => lead.id)).toEqual(["a"]);
    expect(leadsForView(leads, "antrean", "m1").map((lead) => lead.id)).toEqual(["b"]);
    expect(leadsForView(leads, "semua", "m1")).toHaveLength(3);
  });
});

describe("matchesLead", () => {
  it("mencari nama, proyek, dan nomor HP dengan format lokal", () => {
    expect(matchesLead(base, "budi")).toBe(true);
    expect(matchesLead(base, "green")).toBe(true);
    expect(matchesLead(base, "0812 3456")).toBe(true);
    expect(matchesLead(base, "siti")).toBe(false);
    expect(matchesLead(base, "")).toBe(true);
  });

  it("mencari tag", () => {
    expect(matchesLead(base, "rumah pertama")).toBe(true);
    expect(matchesLead(base, "investasi")).toBe(false);
  });
});

describe("matchesTemperature", () => {
  it("menyaring suhu dan lead yang belum dinilai", () => {
    const hot = { ...base, temperature: "panas" as const };
    expect(matchesTemperature(hot, "panas")).toBe(true);
    expect(matchesTemperature(hot, "dingin")).toBe(false);
    expect(matchesTemperature(base, "tanpa")).toBe(true);
    expect(matchesTemperature(hot, "semua")).toBe(true);
  });
});

describe("parseTags", () => {
  it("memisahkan koma, merapikan spasi, huruf kecil, dan tanpa duplikat", () => {
    expect(parseTags(" KPR, rumah   pertama ,kpr,, ")).toEqual(["kpr", "rumah pertama"]);
    expect(parseTags("")).toEqual([]);
  });
});

describe("leadLabelsSchema", () => {
  const leadId = "00000000-0000-4000-8000-000000000001";

  it("mengubah teks tag menjadi daftar", () => {
    const parsed = leadLabelsSchema.parse({ leadId, temperature: "hangat", tags: "kpr, cash" });
    expect(parsed.tags).toEqual(["kpr", "cash"]);
  });

  it("menolak lebih dari sepuluh tag dan tag satu huruf", () => {
    const many = Array.from({ length: 11 }, (_, index) => `tag${String(index)}`).join(",");
    expect(leadLabelsSchema.safeParse({ leadId, temperature: null, tags: many }).success).toBe(
      false,
    );
    expect(leadLabelsSchema.safeParse({ leadId, temperature: null, tags: "a" }).success).toBe(
      false,
    );
  });
});

describe("changeStageSchema", () => {
  const leadId = "00000000-0000-4000-8000-000000000001";

  it("wajib memilih alasan saat batal", () => {
    const result = changeStageSchema.safeParse({ leadId, stage: "batal" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["lostReasonCode"]);
  });

  it("keterangan wajib hanya untuk alasan lainnya", () => {
    expect(
      changeStageSchema.safeParse({ leadId, stage: "batal", lostReasonCode: "harga" }).success,
    ).toBe(true);
    const other = changeStageSchema.safeParse({
      leadId,
      stage: "batal",
      lostReasonCode: "lainnya",
      lostReason: "abc",
    });
    expect(other.error?.issues[0]?.path).toEqual(["lostReason"]);
  });
});

describe("lostReasonText", () => {
  it("menggabungkan label dan keterangan", () => {
    expect(lostReasonText("kpr_ditolak", null)).toBe("KPR ditolak bank");
    expect(lostReasonText("harga", "Minta di bawah 500 juta")).toBe(
      "Harga tidak cocok, Minta di bawah 500 juta",
    );
    expect(lostReasonText("lainnya", "Pindah kota")).toBe("Pindah kota");
    expect(lostReasonText(null, "Catatan lama")).toBe("Catatan lama");
  });
});

describe("template WhatsApp", () => {
  const template = (over: Partial<WaTemplate>): WaTemplate => ({
    id: "t",
    stage: null,
    title: "Umum",
    body: "Halo {nama}",
    sortOrder: 0,
    ...over,
  });

  it("mengisi penanda nama, proyek, dan marketing", () => {
    expect(
      fillTemplate("Halo {nama}, saya {marketing} dari {proyek}. {nama}", {
        nama: "Budi",
        proyek: "Sejahtera Green Village",
        marketing: "Rina",
      }),
    ).toBe("Halo Budi, saya Rina dari Sejahtera Green Village. Budi");
  });

  it("mendahulukan template tahap lead lalu template umum", () => {
    const list = [
      template({ id: "umum", title: "Umum" }),
      template({ id: "survei", stage: "prospek", title: "Ajak survei", sortOrder: 1 }),
      template({ id: "akad", stage: "akad", title: "Akad" }),
    ];
    expect(templatesForStage(list, "prospek").map((item) => item.id)).toEqual(["survei", "umum"]);
  });

  it("membuat tautan wa.me dengan pesan", () => {
    expect(whatsAppLink("+6281234567890")).toBe("https://wa.me/6281234567890");
    expect(whatsAppLink("+6281234567890", "Halo Budi & keluarga")).toBe(
      "https://wa.me/6281234567890?text=Halo%20Budi%20%26%20keluarga",
    );
  });
});
