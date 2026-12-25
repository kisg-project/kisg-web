import { randomInt, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { Json } from "../../src/lib/supabase/database.types";
import { adminClient } from "../fixtures/supabase";
import { expect, storageStateFor, test } from "../fixtures/portal";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";

const SGV_ID = "5a7e0000-0000-4000-8000-000000000001";

type Block = { type: string; content: Record<string, unknown> };

const hero = (headline: string): Block => ({
  type: "hero",
  content: { headline, ctaLabel: "Minta penawaran" },
});

async function insertBlocks(pageId: string, blocks: Block[]) {
  const { error } = await adminClient()
    .from("landing_page_blocks")
    .insert(
      blocks.map((block, index) => ({
        landing_page_id: pageId,
        type: block.type as "hero",
        sort_order: index,
        content: block.content as NonNullable<Json>,
      })),
    );
  if (error) throw error;
}

async function createParent(input: { weight: number; blocks: Block[] }) {
  const slug = `uji-ab-${randomUUID().slice(0, 8)}`;
  const { data, error } = await adminClient()
    .from("landing_pages")
    .insert({
      slug,
      title: `Kampanye ${slug}`,
      project_id: SGV_ID,
      content_status: "terbit",
      traffic_weight: input.weight,
      chat_enabled: false,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  await insertBlocks(data.id, input.blocks);
  return data;
}

async function createVariant(
  parent: { id: string; slug: string },
  input: { key: string; weight: number; status: "draft" | "terbit"; blocks: Block[] },
) {
  const { data, error } = await adminClient()
    .from("landing_pages")
    .insert({
      slug: parent.slug,
      title: `Varian ${input.key}`,
      project_id: SGV_ID,
      variant_of: parent.id,
      variant_key: input.key,
      traffic_weight: input.weight,
      content_status: input.status,
      chat_enabled: false,
    })
    .select("id")
    .single();
  if (error) throw error;
  await insertBlocks(data.id, input.blocks);
  return data;
}

async function variantsOf(parentId: string) {
  const { data, error } = await adminClient()
    .from("landing_pages")
    .select("id, variant_key, traffic_weight, content_status, deleted_at")
    .eq("variant_of", parentId)
    .order("created_at");
  if (error) throw error;
  return data;
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole("dialog").getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

function uniquePhone() {
  const digits = String(randomInt(10_000_000, 99_999_999));
  return { local: `0813${digits}`, e164: `+62813${digits}` };
}

test.describe("Landing page: varian A/B untuk pengunjung", () => {
  test("pengunjung melihat varian sesuai bobot, alamat tetap, lalu kunjungan dan lead tercatat ke varian", async ({
    page,
    context,
  }) => {
    const parent = await createParent({ weight: 0, blocks: [hero("Versi utama uji A/B")] });
    const variant = await createVariant(parent, {
      key: "b",
      weight: 100,
      status: "terbit",
      blocks: [hero("Varian B uji A/B")],
    });

    await page.goto(`/lp/${parent.slug}`);
    await expect(page).toHaveURL(new RegExp(`/lp/${parent.slug}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Varian B uji A/B");
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical ?? "").pathname).toBe(`/lp/${parent.slug}`);
    const cookie = (await context.cookies()).find((item) => item.name === "kis_lpv");
    expect(cookie?.value).toMatch(/^[a-f0-9]{32}$/);
    expect(cookie?.httpOnly).toBe(true);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Varian B uji A/B");
    expect((await context.cookies()).find((item) => item.name === "kis_lpv")?.value).toBe(
      cookie?.value,
    );

    const admin = adminClient();
    await expect
      .poll(
        async () =>
          (
            await admin
              .from("landing_page_visits")
              .select("landing_page_id, visitor_key")
              .in("landing_page_id", [parent.id, variant.id])
          ).data,
      )
      .toEqual([{ landing_page_id: variant.id, visitor_key: cookie?.value }]);

    const phone = uniquePhone();
    const form = page.getByRole("form", { name: "Form minta penawaran" });
    await form.getByLabel("Nama").fill("Uji Varian");
    await form.getByLabel("Nomor WhatsApp").fill(phone.local);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Minta penawaran" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Terima kasih" })).toBeVisible();

    await expect
      .poll(
        async () => (await admin.from("leads").select("id").eq("phone", phone.e164)).data?.length,
      )
      .toBe(1);
    const { data: lead } = await admin
      .from("leads")
      .select("id, source_detail")
      .eq("phone", phone.e164)
      .single();
    expect(lead?.source_detail).toBe(`Landing page: ${parent.title} (varian B)`);
    const { data: submission } = await admin
      .from("form_submissions")
      .select("landing_page_id, page_path")
      .eq("lead_id", lead?.id ?? "")
      .single();
    expect(submission).toEqual({ landing_page_id: variant.id, page_path: `/lp/${parent.slug}` });
  });

  test("varian draf tidak tampil dan pengunjung tetap di versi yang sama saat dimuat ulang", async ({
    page,
  }) => {
    const parent = await createParent({ weight: 50, blocks: [hero("Versi utama tetap")] });
    await createVariant(parent, {
      key: "b",
      weight: 100,
      status: "draft",
      blocks: [hero("Varian draf rahasia")],
    });
    await page.goto(`/lp/${parent.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Versi utama tetap");
    await expect(page.getByText("Varian draf rahasia")).toHaveCount(0);

    const split = await createParent({ weight: 50, blocks: [hero("Versi utama dibagi")] });
    await createVariant(split, {
      key: "b",
      weight: 50,
      status: "terbit",
      blocks: [hero("Varian dibagi")],
    });
    await page.goto(`/lp/${split.slug}`);
    const first = await page.getByRole("heading", { level: 1 }).textContent();
    expect(["Versi utama dibagi", "Varian dibagi"]).toContain(first);
    for (let round = 0; round < 2; round += 1) {
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(first ?? "");
    }

    const invalid = await page.request.get(`/lp/${split.slug}/100`);
    expect(await invalid.text()).toMatch(/<meta name="robots" content="noindex/);
  });

  test("kunjungan dari bot dan dari situs lain tidak dicatat", async ({ page, context }) => {
    const parent = await createParent({ weight: 100, blocks: [hero("Versi utama bot")] });
    await page.goto(`/lp/${parent.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Versi utama bot");
    const seed = (await context.cookies()).find((item) => item.name === "kis_lpv")?.value ?? "";
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("landing_page_visits")
              .select("visitor_key")
              .eq("landing_page_id", parent.id)
          ).data?.length,
      )
      .toBe(1);

    const foreign = await page.request.post("/api/lp/kunjungan", {
      headers: { origin: "https://contoh-lain.test", cookie: `kis_lpv=${"b".repeat(32)}` },
      data: { pageId: parent.id },
    });
    expect(foreign.status()).toBe(403);
    const bot = await page.request.post("/api/lp/kunjungan", {
      headers: { "user-agent": "Googlebot/2.1", cookie: `kis_lpv=${"c".repeat(32)}` },
      data: { pageId: parent.id },
    });
    expect(bot.status()).toBe(204);
    const invalid = await page.request.post("/api/lp/kunjungan", {
      headers: { cookie: `kis_lpv=${seed}` },
      data: { pageId: "bukan-id" },
    });
    expect(invalid.status()).toBe(400);

    const { data } = await adminClient()
      .from("landing_page_visits")
      .select("visitor_key")
      .eq("landing_page_id", parent.id);
    expect(data).toEqual([{ visitor_key: seed }]);
  });
});

test.describe("Panel CMS: varian A/B", () => {
  test.use({ storageState: storageStateFor("cms") });

  test("tambah, atur, ubah blok, jadikan utama, dan hapus varian", async ({ page }) => {
    const parent = await createParent({
      weight: 100,
      blocks: [hero("Versi utama CMS"), { type: "form_lead", content: {} }],
    });
    await page.goto(`/cms/landing-page/${parent.id}`);
    const panel = page.getByRole("region", { name: "Varian A/B" });
    const list = panel.getByRole("list", { name: "Daftar varian" });
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.getByRole("listitem", { name: "Versi utama" })).toContainText(
      "100% pengunjung, bobot 100",
    );
    await expectNoA11yViolations(page);

    await panel.getByRole("button", { name: "Tambah varian" }).click();
    await page
      .getByRole("dialog", { name: "Tambah varian" })
      .getByRole("button", { name: "Buat varian" })
      .click();
    await expect(page.getByText("Varian dibuat sebagai draf.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const [created] = await variantsOf(parent.id);
    expect(created).toMatchObject({
      variant_key: "b",
      traffic_weight: 50,
      content_status: "draft",
    });
    const { data: copied } = await adminClient()
      .from("landing_page_blocks")
      .select("type")
      .eq("landing_page_id", created?.id ?? "")
      .order("sort_order");
    expect(copied?.map((block) => block.type)).toEqual(["hero", "form_lead"]);

    await list.getByRole("button", { name: "Atur Varian B" }).click();
    const settings = page.getByRole("dialog", { name: "Atur Varian B" });
    await settings.getByLabel("Bobot (0 sampai 100)").fill("101");
    await settings.getByRole("button", { name: "Simpan" }).click();
    await expect(settings.getByText("Bobot maksimal 100.")).toBeVisible();
    await settings.getByLabel("Bobot (0 sampai 100)").fill("25");
    await chooseOption(page, "Status", "Aktif");
    await settings.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Varian B disimpan.")).toBeVisible();
    await expect
      .poll(async () => (await variantsOf(parent.id))[0])
      .toMatchObject({ traffic_weight: 25, content_status: "terbit" });
    await expect(list.getByRole("listitem", { name: "Varian B" })).toContainText(
      "20% pengunjung, bobot 25",
    );

    await list.getByRole("link", { name: "Ubah blok Varian B" }).click();
    await expect(page).toHaveURL(`/cms/landing-page/${created?.id ?? ""}`);
    await expect(
      page.getByRole("heading", { level: 1, name: `Varian B, ${parent.title}` }),
    ).toBeVisible();
    await expect(page.getByRole("form", { name: "Pengaturan landing page" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ubah Hero dan form singkat" }).click();
    const heroDialog = page.getByRole("dialog");
    await heroDialog.getByLabel("Judul utama").fill("Judul varian B dari CMS");
    await heroDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Blok tersimpan.")).toBeVisible();
    await page.getByRole("link", { name: "Kembali ke versi utama" }).click();
    await expect(page).toHaveURL(`/cms/landing-page/${parent.id}`);

    await list.getByRole("button", { name: "Jadikan Varian B versi utama" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Jadikan utama" }).click();
    await expect(page.getByText("Varian B sekarang menjadi versi utama.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    const { data: promoted } = await adminClient()
      .from("landing_page_blocks")
      .select("content")
      .eq("landing_page_id", parent.id)
      .eq("type", "hero")
      .single();
    expect(promoted?.content).toMatchObject({ headline: "Judul varian B dari CMS" });
    expect((await variantsOf(parent.id))[0]?.deleted_at).not.toBeNull();

    await panel.getByRole("button", { name: "Tambah varian" }).click();
    await page
      .getByRole("dialog", { name: "Tambah varian" })
      .getByRole("button", { name: "Buat varian" })
      .click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await list.getByRole("button", { name: "Hapus Varian B" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Hapus varian" }).click();
    await expect(page.getByText("Varian B dihapus.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    expect((await variantsOf(parent.id)).every((row) => row.deleted_at !== null)).toBe(true);

    await expectResponsive(page);
  });

  test("tombol tambah varian nonaktif saat sudah ada tiga varian", async ({ page }) => {
    const parent = await createParent({ weight: 100, blocks: [hero("Versi utama penuh")] });
    for (const key of ["b", "c", "d"]) {
      await createVariant(parent, { key, weight: 50, status: "draft", blocks: [hero(key)] });
    }
    await page.goto(`/cms/landing-page/${parent.id}`);
    await expect(
      page.getByRole("list", { name: "Daftar varian" }).getByRole("listitem"),
    ).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Tambah varian" })).toBeDisabled();
    await page.goto("/cms/landing-page");
    await expect(page.getByRole("list", { name: "Daftar landing page" })).toContainText(
      "4 versi diuji",
    );
  });
});

test.describe("Laporan CRM: landing page", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("owner melihat pengunjung per landing page dan per varian", async ({ page }) => {
    const parent = await createParent({ weight: 50, blocks: [hero("Versi utama laporan")] });
    const variant = await createVariant(parent, {
      key: "b",
      weight: 50,
      status: "terbit",
      blocks: [hero("Varian laporan")],
    });
    const visitor = () => randomUUID().replaceAll("-", "");
    const { error } = await adminClient()
      .from("landing_page_visits")
      .insert([
        { landing_page_id: parent.id, visitor_key: visitor() },
        { landing_page_id: parent.id, visitor_key: visitor() },
        { landing_page_id: variant.id, visitor_key: visitor() },
      ]);
    if (error) throw error;

    await page.goto("/portal/crm/laporan");
    const report = page.getByRole("list", { name: "Laporan per landing page" });
    const item = report.getByRole("button", { name: new RegExp(parent.title) });
    await expect(item).toContainText("3 pengunjung, 0 lead, 0 closing");
    await item.click();
    const dialog = page.getByRole("dialog", { name: parent.title });
    await expect(dialog.getByText(`/lp/${parent.slug}`)).toBeVisible();
    await expect(dialog.getByText("Versi utama")).toBeVisible();
    await expect(dialog.getByText("2 pengunjung, 0 lead, 0%")).toBeVisible();
    await expect(dialog.getByText("Varian B")).toBeVisible();
    await expect(dialog.getByText("1 pengunjung, 0 lead, 0%")).toBeVisible();
  });
});

test.describe("Laporan CRM: landing page untuk finance", () => {
  test.use({ storageState: storageStateFor("finance") });

  test("finance hanya melihat penjualan, tanpa laporan landing page", async ({ page }) => {
    await page.goto("/portal/crm/laporan");
    await expect(page.getByRole("heading", { name: "Penjualan" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Laporan per landing page" })).toHaveCount(0);
  });
});
