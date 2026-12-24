import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  allowed: true,
  turnstile: true,
  rpcError: null as { message: string } | null,
  project: { id: "p1" } as { id: string } | null,
  consent: false,
  metaFails: false,
  landing: {
    id: "lp-1",
    title: "SGV Desember",
    project_id: "p9",
    variant_key: null,
    variant_of: null,
  } as {
    id: string;
    title: string;
    project_id: string;
    variant_key: string | null;
    variant_of: string | null;
  } | null,
  parent: { title: "SGV Utama" } as { title: string } | null,
};
const metaEvents: Record<string, unknown>[] = [];
const inserts: { table: string; row: Record<string, unknown> }[] = [];
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>(() =>
  Promise.resolve(
    state.rpcError
      ? { data: null, error: state.rpcError }
      : { data: [{ lead_id: "lead-1", is_new: true }], error: null },
  ),
);

function from(table: string) {
  const query = {
    insert: (row: Record<string, unknown>) => {
      inserts.push({ table, row });
      return Promise.resolve({ error: null });
    },
    select: () => query,
    eq: () => query,
    is: () => query,
    maybeSingle: () => Promise.resolve({ data: state.project, error: null }),
  };
  return query;
}

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://kisgroup.co.id" } }));
vi.mock("@/features/crm/server", () => ({ notifyLeadEntry: () => Promise.resolve() }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ from, rpc }) }));
vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: () => {
    let id: unknown = null;
    const query = {
      select: () => query,
      eq: (_column: string, value: unknown) => {
        id = value;
        return query;
      },
      maybeSingle: () =>
        Promise.resolve({
          data: id !== null && id === state.landing?.variant_of ? state.parent : state.landing,
          error: null,
        }),
    };
    return { from: () => query };
  },
}));
vi.mock("@/lib/security/rate-limit", () => ({
  clientIp: () => Promise.resolve("203.0.113.5"),
  hashKey: (value: string) => `hash-${value}`,
  hitRateLimit: () => Promise.resolve(state.allowed),
}));
vi.mock("@/lib/security/turnstile", () => ({
  verifyTurnstile: () => Promise.resolve(state.turnstile),
}));
vi.mock("@/lib/meta", () => ({
  metaConsentGiven: () => Promise.resolve(state.consent),
  metaVisitor: (fbclid?: string) =>
    Promise.resolve({ ip: "203.0.113.5", userAgent: "Mozilla/5.0", fbp: null, fbc: null, fbclid }),
  enqueueMetaEvent: (event: Record<string, unknown>) => {
    if (state.metaFails) return Promise.reject(new Error("antrean penuh"));
    metaEvents.push(event);
    return Promise.resolve(true);
  },
  flushMetaOutboxLater: () => undefined,
}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve({ get: () => "Mozilla/5.0" }),
}));

const { submitLeadAction } = await import("./submit-lead");

const valid = {
  fullName: "Budi",
  phone: "0812-3456-7890",
  email: "",
  message: "Info unit",
  consent: true,
  website: "",
  formKind: "minat" as const,
  projectSlug: "sejahtera-green-village",
  pagePath: "/proyek/sejahtera-green-village",
  tracking: { utmSource: "facebook", landingPath: "/proyek/sejahtera-green-village" },
};

beforeEach(() => {
  state.allowed = true;
  state.turnstile = true;
  state.rpcError = null;
  state.project = { id: "p1" };
  state.consent = false;
  state.metaFails = false;
  state.landing = {
    id: "lp-1",
    title: "SGV Desember",
    project_id: "p9",
    variant_key: null,
    variant_of: null,
  };
  state.parent = { title: "SGV Utama" };
  inserts.length = 0;
  metaEvents.length = 0;
  rpc.mockClear();
  vi.unstubAllEnvs();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const statuses = () =>
  inserts.filter((i) => i.table === "form_submissions").map((i) => i.row.status);

describe("submitLeadAction", () => {
  it("menyimpan lead dengan nomor E.164, proyek, sumber, UTM, dan catatan kiriman", async () => {
    const result = await submitLeadAction(valid);
    expect(result.data).toEqual({ ok: true, brochureUrl: null, metaTracked: false });
    expect(rpc).toHaveBeenCalledWith(
      "upsert_lead",
      expect.objectContaining({
        p_phone: "+6281234567890",
        p_project_id: "p1",
        p_source_kind: "website",
        p_source_detail: "Form minat website",
        p_email: null,
        p_note: "Info unit",
      }),
    );
    expect(inserts.find((i) => i.table === "utm_touchpoints")?.row).toMatchObject({
      lead_id: "lead-1",
      utm_source: "facebook",
    });
    expect(statuses()).toEqual(["diterima"]);
  });

  it("brosur menambah catatan permintaan brosur dan mengembalikan tautan PDF", async () => {
    const result = await submitLeadAction({
      ...valid,
      formKind: "brosur",
      projectSlug: "sejahtera-green-village",
      message: "",
    });
    expect(rpc).toHaveBeenCalledWith(
      "upsert_lead",
      expect.objectContaining({ p_note: "Minta brosur." }),
    );
    expect(result.data?.brochureUrl).toMatch(
      /^\/brosur\/sejahtera-green-village-[0-9a-f]{8}\.pdf$/,
    );
  });

  it("honeypot terisi: jawaban sukses tanpa menyimpan lead", async () => {
    const result = await submitLeadAction({ ...valid, website: "spam" });
    expect(result.data).toEqual({ ok: true, brochureUrl: null, metaTracked: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(statuses()).toEqual(["ditolak_honeypot"]);
  });

  it("rate limit dan Turnstile gagal ditolak dengan pesan dan dicatat", async () => {
    state.allowed = false;
    expect((await submitLeadAction(valid)).serverError).toMatch(/Terlalu banyak kiriman/);
    state.allowed = true;
    state.turnstile = false;
    expect((await submitLeadAction(valid)).serverError).toMatch(/Verifikasi keamanan gagal/);
    expect(statuses()).toEqual(["ditolak_rate_limit", "ditolak_turnstile"]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("form tidak menulis di preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await submitLeadAction(valid)).serverError).toMatch(/tidak aktif di preview/);
    expect(inserts).toEqual([]);
  });

  it("tanpa persetujuan ditolak validasi sebelum menyentuh database", async () => {
    const result = await submitLeadAction({ ...valid, consent: false });
    expect(result.validationErrors).toBeDefined();
    expect(inserts).toEqual([]);
  });

  it("event Lead Meta hanya diantrekan setelah pengunjung menerima cookie", async () => {
    const metaEventId = "6f4a1c1e-3b0a-4f43-9d8e-0d6a4b0e7c11";
    expect((await submitLeadAction({ ...valid, metaEventId })).data?.metaTracked).toBe(false);
    expect(metaEvents).toEqual([]);

    state.consent = true;
    const result = await submitLeadAction({
      ...valid,
      email: "budi@contoh.id",
      metaEventId,
      tracking: { ...valid.tracking, fbclid: "klik-iklan" },
    });
    expect(result.data?.metaTracked).toBe(true);
    expect(metaEvents[0]).toMatchObject({
      name: "Lead",
      eventId: metaEventId,
      source: "website",
      url: "https://kisgroup.co.id/proyek/sejahtera-green-village",
      email: "budi@contoh.id",
      phone: "+6281234567890",
      externalId: "lead-1",
      leadId: "lead-1",
      visitor: { fbclid: "klik-iklan" },
      customData: { content_ids: ["sejahtera-green-village"], content_type: "product" },
    });
  });

  it("buku tamu dan antrean Meta yang gagal tidak menggagalkan form", async () => {
    state.consent = true;
    const metaEventId = "6f4a1c1e-3b0a-4f43-9d8e-0d6a4b0e7c12";
    const guest = await submitLeadAction({ ...valid, formKind: "buku_tamu", metaEventId });
    expect(guest.data?.metaTracked).toBe(false);
    expect(metaEvents).toEqual([]);
    state.metaFails = true;
    const result = await submitLeadAction({ ...valid, metaEventId });
    expect(result.data).toEqual({ ok: true, brochureUrl: null, metaTracked: false });
  });

  it("landing page aktif: sumber landing_page, proyek dari halaman, dan id halaman tercatat", async () => {
    const landingPageId = "0b8a3c7e-1d2f-4a5b-9c6d-7e8f9a0b1c2d";
    const result = await submitLeadAction({
      ...valid,
      formKind: "landing_page",
      projectSlug: undefined,
      landingPageId,
      message: "",
    });
    expect(result.data?.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith(
      "upsert_lead",
      expect.objectContaining({
        p_project_id: "p9",
        p_source_kind: "landing_page",
        p_source_detail: "Landing page: SGV Desember",
      }),
    );
    expect(inserts.find((i) => i.table === "utm_touchpoints")?.row).toMatchObject({
      landing_page_id: "lp-1",
    });
    expect(inserts.find((i) => i.table === "form_submissions")?.row).toMatchObject({
      form_kind: "landing_page",
      landing_page_id: "lp-1",
      status: "diterima",
    });
  });

  it("lead dari varian mencatat id varian dan nama halaman utama dengan huruf varian", async () => {
    state.landing = {
      id: "lp-b",
      title: "SGV Utama, varian B",
      project_id: "p9",
      variant_key: "b",
      variant_of: "lp-1",
    };
    const result = await submitLeadAction({
      ...valid,
      formKind: "landing_page",
      projectSlug: undefined,
      landingPageId: "0b8a3c7e-1d2f-4a5b-9c6d-7e8f9a0b1c2d",
      message: "",
    });
    expect(result.data?.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith(
      "upsert_lead",
      expect.objectContaining({ p_source_detail: "Landing page: SGV Utama (varian B)" }),
    );
    expect(inserts.find((i) => i.table === "form_submissions")?.row).toMatchObject({
      landing_page_id: "lp-b",
    });
  });

  it("landing page yang tidak aktif ditolak tanpa menyimpan lead", async () => {
    state.landing = null;
    const result = await submitLeadAction({
      ...valid,
      formKind: "landing_page",
      landingPageId: "0b8a3c7e-1d2f-4a5b-9c6d-7e8f9a0b1c2d",
    });
    expect(result.serverError).toMatch(/sudah tidak aktif/);
    expect(rpc).not.toHaveBeenCalled();
    expect(statuses()).toEqual(["ditolak_validasi"]);
  });

  it("gagal simpan memberi pesan umum tanpa detail teknis", async () => {
    state.rpcError = { message: "relation does not exist" };
    expect((await submitLeadAction(valid)).serverError).toBe(
      "Terjadi kesalahan di server. Coba lagi sebentar lagi.",
    );
  });
});
