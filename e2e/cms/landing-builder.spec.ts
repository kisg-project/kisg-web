import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { Json } from "../../src/lib/supabase/database.types";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

const SGV_ID = "5a7e0000-0000-4000-8000-000000000001";
const UUID = /[0-9a-f-]{36}/;

async function seedLandingPage(blocks: { type: string; content: Record<string, unknown> }[]) {
  const slug = `uji-${randomUUID().slice(0, 8)}`;
  const admin = adminClient();
  const { data: page, error } = await admin
    .from("landing_pages")
    .insert({ slug, title: `Kampanye ${slug}`, project_id: SGV_ID, content_status: "draft" })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const { error: blockError } = await admin.from("landing_page_blocks").insert(
    blocks.map((block, index) => ({
      landing_page_id: page.id,
      type: block.type as "hero",
      sort_order: index,
      content: block.content as NonNullable<Json>,
    })),
  );
  if (blockError) throw blockError;
  return page;
}

async function blocksOf(pageId: string) {
  const { data, error } = await adminClient()
    .from("landing_page_blocks")
    .select("type, sort_order, is_visible, content")
    .eq("landing_page_id", pageId)
    .order("sort_order");
  if (error) throw error;
  return data;
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const HERO = {
  type: "hero",
  content: { headline: "Rumah dua kamar di Tambun Selatan", ctaLabel: "Minta penawaran" },
};

test.describe("Panel CMS: builder landing page", () => {
  test.use({ storageState: storageStateFor("cms") });

  test("buat landing page: draf dengan blok bawaan, pratinjau HP dan desktop", async ({ page }) => {
    const slug = `promo-${randomUUID().slice(0, 8)}`;
    await page.goto("/cms");
    await expect(page.getByRole("list", { name: "Ringkasan konten" })).toContainText(
      "Landing page",
    );
    await page
      .getByRole("navigation", { name: "Menu CMS" })
      .getByRole("link", { name: "Landing page" })
      .click();
    await expect(page).toHaveURL("/cms/landing-page");
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Buat landing page" }).click();
    const dialog = page.getByRole("dialog", { name: "Buat landing page" });
    await dialog.getByLabel("Judul internal").fill("Promo akhir tahun SGV");
    await dialog.getByLabel("Slug (alamat halaman)").fill(slug);
    await chooseOption(page, "Proyek", "Sejahtera Green Village");
    await dialog.getByRole("button", { name: "Buat" }).click();

    await expect(page).toHaveURL(new RegExp(`/cms/landing-page/${UUID.source}$`));
    await expect(page.getByText("Landing page dibuat sebagai draf.")).toBeVisible();
    const id = page.url().split("/").pop() ?? "";

    const { data: row } = await adminClient()
      .from("landing_pages")
      .select("slug, content_status, project_id")
      .eq("id", id)
      .single();
    expect(row).toEqual({ slug, content_status: "draft", project_id: SGV_ID });
    expect((await blocksOf(id)).map((block) => block.type)).toEqual([
      "hero",
      "tipe_unit",
      "galeri",
      "lokasi",
      "simulasi_kpr",
      "faq",
      "form_lead",
      "cta_wa",
    ]);

    const preview = page.frameLocator('iframe[title="Pratinjau HP"]');
    await expect(
      preview.getByRole("heading", {
        level: 1,
        name: "Sejahtera Green Village: harga dan unit tersedia",
      }),
    ).toBeVisible();
    await expect(preview.getByRole("button", { name: "Minta penawaran" }).first()).toBeDisabled();

    await page.getByRole("button", { name: "Desktop" }).click();
    await expect(page.locator('iframe[title="Pratinjau Desktop"]')).toBeVisible();
    await expect(page.getByRole("region", { name: "Bingkai pratinjau Desktop" })).toHaveAttribute(
      "tabindex",
      "0",
    );

    const response = await page.request.get(`/cms/pratinjau/${id}`);
    expect(response.headers()["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");

    await expectNoA11yViolations(page);
    await expectResponsive(page);
  });

  test("slug kembar ditolak dengan pesan yang jelas", async ({ page }) => {
    const existing = await seedLandingPage([HERO]);
    await page.goto("/cms/landing-page");
    await page.getByRole("button", { name: "Buat landing page" }).click();
    const dialog = page.getByRole("dialog", { name: "Buat landing page" });
    await dialog.getByLabel("Judul internal").fill("Kampanye duplikat");
    await dialog.getByLabel("Slug (alamat halaman)").fill(existing.slug);
    await chooseOption(page, "Proyek", "Sejahtera Green Village");
    await dialog.getByRole("button", { name: "Buat" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Slug sudah dipakai");
    await expect(page).toHaveURL("/cms/landing-page");
  });

  test("urutan, sembunyikan, dan tambah blok tersimpan dan tampil di pratinjau", async ({
    page,
  }) => {
    const lp = await seedLandingPage([
      HERO,
      { type: "tipe_unit", content: {} },
      { type: "galeri", content: {} },
      { type: "form_lead", content: {} },
    ]);
    await page.goto(`/cms/landing-page/${lp.id}`);
    const order = page.getByRole("list", { name: "Urutan blok" });
    await expect(order.getByRole("listitem")).toHaveCount(4);

    await page.getByRole("button", { name: "Turunkan Tipe dan harga" }).click();
    await expect(page.getByText("Urutan blok tersimpan.")).toBeVisible();
    await expect
      .poll(async () => (await blocksOf(lp.id)).map((block) => block.type))
      .toEqual(["hero", "galeri", "tipe_unit", "form_lead"]);

    await page.getByRole("button", { name: "Seret Form penawaran untuk memindah urutan" }).focus();
    await page.keyboard.press("ArrowUp");
    await expect
      .poll(async () => (await blocksOf(lp.id)).map((block) => block.type))
      .toEqual(["hero", "galeri", "form_lead", "tipe_unit"]);

    await page.getByRole("button", { name: "Sembunyikan Galeri" }).click();
    await expect(order.getByText("Disembunyikan")).toBeVisible();
    await expect
      .poll(
        async () => (await blocksOf(lp.id)).find((block) => block.type === "galeri")?.is_visible,
      )
      .toBe(false);

    await page.getByRole("button", { name: "Tambah blok" }).click();
    await chooseOption(page, "Jenis blok", "Keunggulan");
    await page.getByRole("button", { name: "Lanjut" }).click();
    const blockDialog = page.getByRole("dialog", { name: "Tambah Keunggulan" });
    await blockDialog.getByLabel("Judul bagian").fill("Alasan pembeli memilih SGV");
    await blockDialog.getByRole("button", { name: "Tambah poin" }).click();
    await blockDialog.getByLabel("Judul poin 1").fill("Sertifikat SHM");
    await blockDialog.getByLabel("Isi poin 1").fill("Setiap unit memakai sertifikat hak milik.");
    await blockDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Blok ditambahkan.")).toBeVisible();
    await expect(order.getByRole("listitem")).toHaveCount(5);
    await expect.poll(async () => (await blocksOf(lp.id)).at(-1)?.type).toBe("keunggulan");

    const preview = page.frameLocator('iframe[title="Pratinjau HP"]');
    await expect(
      preview.getByRole("heading", { name: "Alasan pembeli memilih SGV" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Hapus Keunggulan" }).click();
    await page.getByRole("button", { name: "Hapus blok" }).click();
    await expect(order.getByRole("listitem")).toHaveCount(4);
    await expect.poll(async () => (await blocksOf(lp.id)).length).toBe(4);
  });

  test("terbitkan landing page: tampil di /lp dan sitemap, lalu arsip menyembunyikannya", async ({
    page,
  }) => {
    const lp = await seedLandingPage([HERO, { type: "form_lead", content: {} }]);
    await page.goto(`/cms/landing-page/${lp.id}`);
    const settings = page.getByRole("form", { name: "Pengaturan landing page" });
    await chooseOption(page, "Status", "Terbit");
    await settings.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(page.getByText("Pengaturan landing page tersimpan.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Lihat di website" })).toHaveAttribute(
      "href",
      new RegExp(`/lp/${lp.slug}$`),
    );

    const live = await page.request.get(`/lp/${lp.slug}`);
    expect(live.status()).toBe(200);
    expect(await live.text()).toContain("Rumah dua kamar di Tambun Selatan");
    await expect
      .poll(async () =>
        (await (await page.request.get("/sitemap.xml")).text()).includes(`/lp/${lp.slug}`),
      )
      .toBe(true);

    await chooseOption(page, "Status", "Arsip");
    await settings.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(page.getByText("Pengaturan landing page tersimpan.")).toBeVisible();
    await expect
      .poll(async () =>
        (await (await page.request.get(`/lp/${lp.slug}`)).text()).includes(
          "Penawaran ini sudah berakhir",
        ),
      )
      .toBe(true);
  });

  test("hapus landing page dari editor kembali ke daftar", async ({ page }) => {
    const lp = await seedLandingPage([HERO]);
    await page.goto(`/cms/landing-page/${lp.id}`);
    await page.getByRole("button", { name: "Hapus", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Hapus landing page" }).click();
    await expect(page).toHaveURL("/cms/landing-page");
    await expect(page.getByRole("list", { name: "Daftar landing page" })).not.toContainText(
      lp.title,
    );
    const { data } = await adminClient()
      .from("landing_pages")
      .select("deleted_at")
      .eq("id", lp.id)
      .single();
    expect(data?.deleted_at).not.toBeNull();
  });

  test("pratinjau dengan alamat salah menampilkan 404 CMS", async ({ page }) => {
    await page.goto(`/cms/pratinjau/${randomUUID()}`);
    await expect(page.getByRole("heading", { name: "Landing page tidak ditemukan" })).toBeVisible();
    await page.goto("/cms/landing-page/bukan-id");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  });
});

test.describe("Panel CMS: builder tanpa sesi", () => {
  test("pratinjau dan editor wajib masuk CMS", async ({ page }) => {
    await page.goto(`/cms/pratinjau/${randomUUID()}`);
    await expect(page).toHaveURL(/\/cms\/login\?next=/);
    await page.goto("/cms/landing-page");
    await expect(page).toHaveURL(/\/cms\/login\?next=%2Fcms%2Flanding-page$/);
  });
});
