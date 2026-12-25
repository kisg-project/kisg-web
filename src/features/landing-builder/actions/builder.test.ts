import { beforeEach, describe, expect, it, vi } from "vitest";

const PAGE_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const PROJECT_ID = "4fa85f64-5717-4562-b3fc-2c963f66afa7";
const BLOCK_ID = "5fa85f64-5717-4562-b3fc-2c963f66afa8";
const OTHER_ID = "6fa85f64-5717-4562-b3fc-2c963f66afa9";

type DbError = { code?: string; message: string } | null;
interface Call {
  table: string;
  op: "select" | "insert" | "update" | "delete";
  values: unknown;
}
type Responder = (call: Call) => { data: unknown; error: DbError };

const state = {
  roles: ["cms"] as string[],
  respond: (() => ({ data: null, error: null })) as Responder,
  rpcError: null as DbError,
  rpcData: null as unknown,
};
const calls: Call[] = [];
const rpc = vi.fn<(name: string, args: unknown) => Promise<{ data: unknown; error: DbError }>>();
const updateTag = vi.fn<(tag: string) => void>();

vi.mock("next/cache", () => ({ updateTag }));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/lib/auth/account-roles", () => ({
  loadAccountRoles: () =>
    Promise.resolve({ roles: state.roles, profile: { email: "cms@kis.test" } }),
}));

function from(table: string) {
  const call: Call = { table, op: "select", values: null };
  const settle = () => {
    calls.push({ ...call });
    return Promise.resolve(state.respond(call));
  };
  const query = {
    select: () => query,
    eq: () => query,
    is: () => query,
    order: () => query,
    limit: () => query,
    insert: (values: unknown) => {
      call.op = "insert";
      call.values = values;
      return query;
    },
    update: (values: unknown) => {
      call.op = "update";
      call.values = values;
      return query;
    },
    delete: () => {
      call.op = "delete";
      return query;
    },
    single: settle,
    maybeSingle: settle,
    then: (resolve: (value: unknown) => void, reject: (reason: unknown) => void) =>
      settle().then(resolve, reject),
  };
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () =>
    Promise.resolve({
      auth: { getClaims: () => Promise.resolve({ data: { claims: { sub: "cms-1" } } }) },
      from,
      rpc: (name: string, args: unknown) => {
        void rpc(name, args);
        return Promise.resolve({
          data: state.rpcError ? null : state.rpcData,
          error: state.rpcError,
        });
      },
    }),
}));

const {
  createLandingPageAction,
  createLandingVariantAction,
  promoteLandingVariantAction,
  saveVariantSettingsAction,
  deleteLandingBlockAction,
  deleteLandingPageAction,
  reorderLandingBlocksAction,
  saveLandingBlockAction,
  saveLandingSettingsAction,
  setLandingBlockVisibilityAction,
} = await import("./builder");

const ok = (data: unknown) => ({ data, error: null });
const writes = (op: Call["op"], table?: string) =>
  calls.filter((call) => call.op === op && (!table || call.table === table));

beforeEach(() => {
  state.roles = ["cms"];
  state.respond = () => ok(null);
  state.rpcError = null;
  state.rpcData = null;
  calls.length = 0;
  rpc.mockClear();
  updateTag.mockClear();
});

describe("createLandingPageAction", () => {
  const input = { title: "Promo akhir tahun", slug: "promo-akhir-tahun", projectId: PROJECT_ID };

  it("membuat draf dengan delapan blok bawaan berurutan", async () => {
    state.respond = (call) => {
      if (call.table === "projects")
        return ok({ id: PROJECT_ID, name: "Sejahtera Green Village", status: "tersedia" });
      if (call.table === "landing_pages") return ok({ id: PAGE_ID });
      return ok(null);
    };
    expect((await createLandingPageAction(input)).data).toEqual({ id: PAGE_ID });
    expect(writes("insert", "landing_pages")[0]?.values).toMatchObject({
      title: "Promo akhir tahun",
      slug: "promo-akhir-tahun",
      project_id: PROJECT_ID,
      created_by: "cms-1",
    });
    const blocks = writes("insert", "landing_page_blocks")[0]?.values as {
      type: string;
      sort_order: number;
    }[];
    expect(blocks.map((block) => block.type)).toEqual([
      "hero",
      "tipe_unit",
      "galeri",
      "lokasi",
      "simulasi_kpr",
      "faq",
      "form_lead",
      "cta_wa",
    ]);
    expect(blocks.map((block) => block.sort_order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(updateTag).toHaveBeenCalledWith("landing-pages");
  });

  it("menolak proyek yang tidak ada, sold out, dan slug kembar", async () => {
    expect((await createLandingPageAction(input)).serverError).toMatch(/Proyek tidak ditemukan/);
    state.respond = () => ok({ id: PROJECT_ID, name: "Lama", status: "sold_out" });
    expect((await createLandingPageAction(input)).serverError).toMatch(/sold out/);
    state.respond = (call) =>
      call.table === "projects"
        ? ok({ id: PROJECT_ID, name: "Baru", status: "tersedia" })
        : { data: null, error: { code: "23505", message: "duplicate" } };
    expect((await createLandingPageAction(input)).serverError).toMatch(/Slug sudah dipakai/);
    expect(writes("insert", "landing_page_blocks")).toHaveLength(0);
  });

  it("hanya akun CMS yang boleh membuat landing page", async () => {
    state.roles = ["owner"];
    expect((await createLandingPageAction(input)).serverError).toBe(
      "Anda tidak punya akses untuk aksi ini.",
    );
    expect(calls).toHaveLength(0);
  });
});

describe("saveLandingSettingsAction", () => {
  const input = {
    id: PAGE_ID,
    title: "Promo akhir tahun",
    slug: "promo-baru",
    projectId: PROJECT_ID,
    status: "terjadwal" as const,
    publishAt: "2026-12-31T08:00:00+07:00",
    seoTitle: "",
    seoDescription: "",
    chatEnabled: true,
  };

  it("menyimpan jadwal terbit UTC, SEO kosong menjadi null, dan cache slug lama dan baru", async () => {
    state.respond = (call) => {
      if (call.table === "landing_pages" && call.op === "select") return ok({ slug: "promo-lama" });
      if (call.table === "projects") return ok({ status: "tersedia" });
      return ok(null);
    };
    expect((await saveLandingSettingsAction(input)).data).toEqual({ ok: true });
    expect(writes("update", "landing_pages")[0]?.values).toEqual({
      title: "Promo akhir tahun",
      slug: "promo-baru",
      project_id: PROJECT_ID,
      content_status: "terjadwal",
      publish_at: "2026-12-31T01:00:00.000Z",
      seo_title: null,
      seo_description: null,
      chat_enabled: true,
    });
    expect(updateTag).toHaveBeenCalledWith("lp:promo-lama");
    expect(updateTag).toHaveBeenCalledWith("lp:promo-baru");
  });

  it("status selain terjadwal mengosongkan jadwal", async () => {
    state.respond = (call) =>
      call.table === "projects" ? ok({ status: "tersedia" }) : ok({ slug: "promo-lama" });
    await saveLandingSettingsAction({ ...input, status: "terbit", publishAt: "" });
    expect(writes("update")[0]?.values).toMatchObject({
      content_status: "terbit",
      publish_at: null,
    });
  });

  it("menolak halaman hilang, proyek hilang, terbit untuk proyek sold out, dan jadwal kosong", async () => {
    expect((await saveLandingSettingsAction(input)).serverError).toMatch(/Landing page tidak/);
    state.respond = (call) => (call.table === "projects" ? ok(null) : ok({ slug: "a" }));
    expect((await saveLandingSettingsAction(input)).serverError).toMatch(/Proyek tidak/);
    state.respond = (call) =>
      call.table === "projects" ? ok({ status: "sold_out" }) : ok({ slug: "a" });
    expect((await saveLandingSettingsAction(input)).serverError).toMatch(/draf atau arsip/);
    expect((await saveLandingSettingsAction({ ...input, status: "draft" })).data).toEqual({
      ok: true,
    });
    const invalid = await saveLandingSettingsAction({ ...input, publishAt: "" });
    expect(invalid.validationErrors?.publishAt?._errors).toEqual(["Isi tanggal dan jam terbit."]);
  });
});

describe("saveLandingBlockAction", () => {
  const heroContent = { headline: "Rumah dua lantai di Tambun", ctaLabel: "Minta penawaran" };

  it("mengubah blok yang ada dan menolak isi blok yang tidak valid", async () => {
    state.respond = (call) =>
      call.table === "landing_pages" ? ok({ slug: "promo" }) : ok({ id: BLOCK_ID });
    const saved = await saveLandingBlockAction({
      id: BLOCK_ID,
      pageId: PAGE_ID,
      type: "hero",
      content: heroContent,
    });
    expect(saved.data).toEqual({ id: BLOCK_ID });
    expect(writes("update", "landing_page_blocks")[0]?.values).toMatchObject({
      content: expect.objectContaining({ headline: "Rumah dua lantai di Tambun" }) as unknown,
    });
    expect(updateTag).toHaveBeenCalledWith("lp:promo");
    const invalid = await saveLandingBlockAction({
      pageId: PAGE_ID,
      type: "hero",
      content: { headline: "" },
    });
    expect(invalid.serverError).toBeTruthy();
  });

  it("blok baru ditaruh di akhir, hero selalu paling atas", async () => {
    state.respond = (call) => {
      if (call.table === "landing_pages") return ok({ slug: "promo" });
      if (call.op === "select") return ok({ sort_order: 6 });
      return ok({ id: OTHER_ID });
    };
    await saveLandingBlockAction({ pageId: PAGE_ID, type: "faq", content: {} });
    expect(writes("insert")[0]?.values).toMatchObject({ type: "faq", sort_order: 7 });
    await saveLandingBlockAction({ pageId: PAGE_ID, type: "hero", content: heroContent });
    expect(writes("insert")[1]?.values).toMatchObject({ type: "hero", sort_order: -1 });
  });

  it("menolak hero kedua dan blok yang sudah hilang", async () => {
    state.respond = (call) => {
      if (call.table === "landing_pages") return ok({ slug: "promo" });
      if (call.op === "insert") return { data: null, error: { code: "23505", message: "dup" } };
      return ok(null);
    };
    expect(
      (await saveLandingBlockAction({ pageId: PAGE_ID, type: "hero", content: heroContent }))
        .serverError,
    ).toMatch(/satu hero/);
    expect(
      (
        await saveLandingBlockAction({
          id: BLOCK_ID,
          pageId: PAGE_ID,
          type: "faq",
          content: {},
        })
      ).serverError,
    ).toMatch(/Blok tidak ditemukan/);
  });
});

describe("urutan, visibilitas, dan hapus", () => {
  it("urutan dikirim lewat RPC, urutan tidak lengkap ditolak dengan pesan dari database", async () => {
    state.respond = () => ok({ slug: "promo" });
    expect(
      (await reorderLandingBlocksAction({ pageId: PAGE_ID, ids: [OTHER_ID, BLOCK_ID] })).data,
    ).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("reorder_landing_blocks", {
      p_page: PAGE_ID,
      p_ids: [OTHER_ID, BLOCK_ID],
    });
    state.rpcError = { code: "22023", message: "Urutan blok tidak lengkap. Muat ulang halaman." };
    expect(
      (await reorderLandingBlocksAction({ pageId: PAGE_ID, ids: [BLOCK_ID] })).serverError,
    ).toBe("Urutan blok tidak lengkap. Muat ulang halaman.");
  });

  it("sembunyikan dan hapus blok memperbarui cache halamannya", async () => {
    state.respond = (call) =>
      call.table === "landing_pages" ? ok({ slug: "promo" }) : ok({ landing_page_id: PAGE_ID });
    expect((await setLandingBlockVisibilityAction({ id: BLOCK_ID, visible: false })).data).toEqual({
      ok: true,
    });
    expect(writes("update", "landing_page_blocks")[0]?.values).toEqual({ is_visible: false });
    expect((await deleteLandingBlockAction({ id: BLOCK_ID })).data).toEqual({ ok: true });
    expect(writes("delete", "landing_page_blocks")).toHaveLength(1);
    expect(updateTag).toHaveBeenCalledWith("lp:promo");
  });

  it("blok yang hilang ditolak", async () => {
    expect(
      (await setLandingBlockVisibilityAction({ id: BLOCK_ID, visible: true })).serverError,
    ).toMatch(/Blok tidak ditemukan/);
    expect((await deleteLandingBlockAction({ id: BLOCK_ID })).serverError).toMatch(
      /Blok tidak ditemukan/,
    );
  });

  it("hapus landing page adalah soft delete", async () => {
    state.respond = () => ok({ slug: "promo" });
    expect((await deleteLandingPageAction({ id: PAGE_ID })).data).toEqual({ ok: true });
    expect(writes("update", "landing_pages")[0]?.values).toEqual({
      deleted_at: expect.any(String) as unknown,
    });
    state.respond = () => ok(null);
    expect((await deleteLandingPageAction({ id: PAGE_ID })).serverError).toMatch(/tidak ditemukan/);
  });
});

describe("varian A/B", () => {
  it("membuat varian lewat RPC dan memperbarui cache halaman utama", async () => {
    state.respond = () => ok({ slug: "promo" });
    state.rpcData = OTHER_ID;
    expect((await createLandingVariantAction({ parentId: PAGE_ID })).data).toEqual({
      id: OTHER_ID,
    });
    expect(rpc).toHaveBeenCalledWith("create_landing_variant", { p_parent: PAGE_ID });
    await createLandingVariantAction({ parentId: PAGE_ID, sourceId: BLOCK_ID });
    expect(rpc).toHaveBeenLastCalledWith("create_landing_variant", {
      p_parent: PAGE_ID,
      p_source: BLOCK_ID,
    });
    expect(updateTag).toHaveBeenCalledWith("lp:promo");
  });

  it("batas varian dari database tampil apa adanya, error lain disamarkan", async () => {
    state.respond = () => ok({ slug: "promo" });
    state.rpcError = { code: "22023", message: "Maksimal 3 varian selain versi utama." };
    expect((await createLandingVariantAction({ parentId: PAGE_ID })).serverError).toBe(
      "Maksimal 3 varian selain versi utama.",
    );
    state.rpcError = { message: "connection reset" };
    expect((await createLandingVariantAction({ parentId: PAGE_ID })).serverError).not.toMatch(
      /connection/,
    );
  });

  it("varian menyimpan bobot dan status, versi utama hanya bobot", async () => {
    state.respond = (call) =>
      call.op === "select" ? ok({ slug: "promo", variant_of: PAGE_ID }) : ok(null);
    expect(
      (await saveVariantSettingsAction({ id: OTHER_ID, weight: 30, status: "terbit" })).data,
    ).toEqual({ ok: true });
    expect(writes("update", "landing_pages")[0]?.values).toEqual({
      traffic_weight: 30,
      content_status: "terbit",
    });
    calls.length = 0;
    state.respond = (call) =>
      call.op === "select" ? ok({ slug: "promo", variant_of: null }) : ok(null);
    await saveVariantSettingsAction({ id: PAGE_ID, weight: 70, status: "draft" });
    expect(writes("update", "landing_pages")[0]?.values).toEqual({ traffic_weight: 70 });
  });

  it("bobot di luar 0 sampai 100 dan halaman hilang ditolak", async () => {
    expect(
      (await saveVariantSettingsAction({ id: OTHER_ID, weight: 120 })).validationErrors,
    ).toBeDefined();
    expect((await saveVariantSettingsAction({ id: OTHER_ID, weight: 10 })).serverError).toMatch(
      /tidak ditemukan/,
    );
  });

  it("memakai varian sebagai versi utama lewat RPC", async () => {
    state.respond = () => ok({ slug: "promo" });
    expect((await promoteLandingVariantAction({ id: OTHER_ID })).data).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("promote_landing_variant", { p_variant: OTHER_ID });
    state.rpcError = { code: "22023", message: "Varian tidak ditemukan. Muat ulang halaman." };
    expect((await promoteLandingVariantAction({ id: OTHER_ID })).serverError).toBe(
      "Varian tidak ditemukan. Muat ulang halaman.",
    );
  });

  it("akun selain CMS tidak bisa membuat varian", async () => {
    state.roles = ["marketing"];
    expect((await createLandingVariantAction({ parentId: PAGE_ID })).serverError).toBeDefined();
    expect(rpc).not.toHaveBeenCalled();
  });
});
