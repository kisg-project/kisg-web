import { randomInt, randomUUID } from "node:crypto";
import type { Json } from "../../src/lib/supabase/database.types";
import { adminClient } from "../fixtures/supabase";
import { expect, test } from "../fixtures/portal";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";

const SGV_ID = "5a7e0000-0000-4000-8000-000000000001";

type Status = "draft" | "terjadwal" | "terbit" | "arsip";

async function createLandingPage(input: {
  status: Status;
  publishAt?: string;
  blocks: { type: string; content: Record<string, unknown>; visible?: boolean }[];
}) {
  const slug = `uji-${randomUUID().slice(0, 8)}`;
  const admin = adminClient();
  const { data: page, error } = await admin
    .from("landing_pages")
    .insert({
      slug,
      title: `Kampanye ${slug}`,
      project_id: SGV_ID,
      content_status: input.status,
      publish_at: input.publishAt ?? null,
      chat_enabled: false,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const { error: blockError } = await admin.from("landing_page_blocks").insert(
    input.blocks.map((block, index) => ({
      landing_page_id: page.id,
      type: block.type as "hero",
      sort_order: index,
      is_visible: block.visible ?? true,
      content: block.content as NonNullable<Json>,
    })),
  );
  if (blockError) throw blockError;
  return page;
}

const FULL_BLOCKS = [
  {
    type: "hero",
    content: {
      headline: "Rumah dua kamar di Tambun Selatan",
      subheadline: "Unit siap huni dengan KPR konvensional dan syariah.",
      ctaLabel: "Minta penawaran",
    },
  },
  {
    type: "keunggulan",
    content: {
      title: "Alasan pembeli memilih unit ini",
      items: [{ title: "Sertifikat SHM", text: "Setiap unit memakai sertifikat hak milik." }],
    },
  },
  { type: "tipe_unit", content: {} },
  { type: "lokasi", content: {} },
  { type: "simulasi_kpr", content: {} },
  {
    type: "promo",
    content: { title: "Promo lama", text: "Promo yang sudah berakhir.", endsOn: "2020-01-31" },
  },
  {
    type: "faq",
    content: {
      items: [
        { question: "Apakah bisa KPR syariah?", answer: "Bisa, lewat bank rekanan syariah." },
      ],
    },
  },
  {
    type: "keunggulan",
    visible: false,
    content: {
      title: "Blok tersembunyi",
      items: [{ title: "Poin", text: "Tidak boleh tampil di halaman." }],
    },
  },
  { type: "form_lead", content: { title: "Jadwalkan survei lokasi" } },
  { type: "cta_wa", content: { title: "Tanya unit tersedia" } },
];

function uniquePhone() {
  const digits = String(randomInt(10_000_000, 99_999_999));
  return { local: `0813${digits}`, e164: `+62813${digits}` };
}

test.describe("Landing page iklan", () => {
  test("hero berfoto memuat form penawaran dan galeri tidak mengulang foto hero", async ({
    page,
  }) => {
    const lp = await createLandingPage({
      status: "terbit",
      blocks: [
        {
          type: "hero",
          content: { headline: "Rumah dua kamar di Tambun Selatan", ctaLabel: "Minta penawaran" },
        },
        { type: "galeri", content: { title: "Galeri proyek" } },
      ],
    });
    await page.goto(`/lp/${lp.slug}`);
    const hero = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
    const heroImage = hero.locator("img").first();
    await expect(heroImage).toBeVisible();
    await expect(heroImage).toHaveAttribute("alt", /.+/);
    await expect(hero.getByRole("form", { name: "Form minta penawaran" })).toBeVisible();
    await expect(hero.getByText(/^Mulai Rp \d+ jutaan$/)).toBeVisible();

    const fileOf = (src: string) => decodeURIComponent(src).match(/[\w-]+\.webp/)?.[0] ?? src;
    const heroFile = fileOf((await heroImage.getAttribute("src")) ?? "");
    const gallery = page.getByRole("list", { name: "Galeri Sejahtera Green Village" });
    await expect(gallery.getByRole("listitem").first()).toBeVisible();
    const sources = await gallery
      .locator("img")
      .evaluateAll((images) => images.map((image) => image.getAttribute("src") ?? ""));
    expect(sources.map(fileOf)).not.toContain(heroFile);
    await expectResponsive(page);
  });

  test("landing page terbit tampil tanpa menu utama, SEO lengkap, axe, dan responsif", async ({
    page,
  }) => {
    const lp = await createLandingPage({ status: "terbit", blocks: FULL_BLOCKS });
    await page.goto(`/lp/${lp.slug}`);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Rumah dua kamar di Tambun Selatan",
    );
    await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Alasan pembeli memilih unit ini" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Promo lama" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Blok tersembunyi" })).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Form minta penawaran" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Jadwalkan survei lokasi" })).toBeVisible();

    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical ?? "").pathname).toBe(`/lp/${lp.slug}`);
    await expect(page).toHaveTitle("Rumah dua kamar di Tambun Selatan | KIS Group");
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description).toContain("Unit siap huni");
    expect((description ?? "").length).toBeLessThanOrEqual(160);
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(ogImage).toContain(encodeURIComponent(`/lp/${lp.slug}`));

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.flatMap((text) => {
      const data = JSON.parse(text) as { "@graph"?: { "@type": string }[] };
      return (data["@graph"] ?? []).map((node) => node["@type"]);
    });
    expect(types).toEqual(
      expect.arrayContaining(["RealEstateListing", "FAQPage", "RealEstateAgent"]),
    );

    await expectNoA11yViolations(page);
    await expectResponsive(page);

    const og = await page.request.get(`/og?p=${encodeURIComponent(`/lp/${lp.slug}`)}`);
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");
  });

  test("bar aksi di HP mengarah ke form penawaran dan WhatsApp", async ({ page }) => {
    const lp = await createLandingPage({ status: "terbit", blocks: FULL_BLOCKS });
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto(`/lp/${lp.slug}`);
    const bar = page.getByRole("navigation", { name: "Aksi cepat" });
    await expect(bar.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/6288290957177/,
    );
    await bar.getByRole("link", { name: "Minta penawaran" }).click();
    await expect(page).toHaveURL(/#penawaran$/);
    await expect(page.getByRole("form", { name: "Form minta penawaran" })).toBeInViewport();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(bar).toBeHidden();
  });

  test("form hero menyimpan lead bersumber landing page beserta UTM dan id halaman", async ({
    page,
  }) => {
    const lp = await createLandingPage({ status: "terbit", blocks: FULL_BLOCKS });
    const phone = uniquePhone();
    await page.goto(`/lp/${lp.slug}?utm_source=facebook&utm_medium=paid&utm_campaign=120000000001`);
    const form = page.getByRole("form", { name: "Form minta penawaran" });
    await expect(form.getByLabel("Email (opsional)")).toHaveCount(0);
    await form.getByRole("button", { name: "Minta penawaran" }).click();
    await expect(form.getByText(/Isi nama Anda/)).toBeVisible();

    await form.getByLabel("Nama").fill("Uji Landing");
    await form.getByLabel("Nomor WhatsApp").fill(phone.local);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Minta penawaran" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Terima kasih" })).toBeVisible();

    const admin = adminClient();
    await expect
      .poll(
        async () => (await admin.from("leads").select("id").eq("phone", phone.e164)).data?.length,
      )
      .toBe(1);
    const { data: lead } = await admin
      .from("leads")
      .select("id, source_kind, source_detail, project_id, full_name")
      .eq("phone", phone.e164)
      .single();
    expect(lead).toMatchObject({
      full_name: "Uji Landing",
      source_kind: "landing_page",
      source_detail: `Landing page: ${lp.title}`,
      project_id: SGV_ID,
    });
    const { data: submission } = await admin
      .from("form_submissions")
      .select("form_kind, status, landing_page_id, page_path")
      .eq("lead_id", lead?.id ?? "")
      .single();
    expect(submission).toEqual({
      form_kind: "landing_page",
      status: "diterima",
      landing_page_id: lp.id,
      page_path: `/lp/${lp.slug}`,
    });
    const { data: touch } = await admin
      .from("utm_touchpoints")
      .select("utm_campaign, landing_page_id")
      .eq("lead_id", lead?.id ?? "")
      .single();
    expect(touch).toEqual({ utm_campaign: "120000000001", landing_page_id: lp.id });
  });

  test("draf, terjadwal yang belum waktunya, dan arsip tampil halaman tidak aktif dengan noindex; terjadwal yang lewat tampil", async ({
    page,
    consoleErrors,
  }) => {
    const hero = [FULL_BLOCKS[0] ?? { type: "hero", content: {} }];
    const draft = await createLandingPage({ status: "draft", blocks: hero });
    const later = await createLandingPage({
      status: "terjadwal",
      publishAt: new Date(Date.now() + 86_400_000).toISOString(),
      blocks: hero,
    });
    const archived = await createLandingPage({ status: "arsip", blocks: hero });
    const due = await createLandingPage({
      status: "terjadwal",
      publishAt: new Date(Date.now() - 60_000).toISOString(),
      blocks: hero,
    });

    for (const lp of [draft, later, archived]) {
      await page.goto(`/lp/${lp.slug}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Penawaran ini sudah berakhir" }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Lihat proyek" })).toBeVisible();
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
    }

    await page.goto(`/lp/${due.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Rumah dua kamar di Tambun Selatan",
    );
    const others = consoleErrors.filter((message) => !message.includes("status of 404"));
    consoleErrors.splice(0, consoleErrors.length, ...others);
  });

  test("anon tidak bisa membaca draf lewat API dan tidak bisa menulis landing page", async ({
    page,
  }) => {
    const draft = await createLandingPage({
      status: "draft",
      blocks: [FULL_BLOCKS[0] ?? { type: "hero", content: {} }],
    });
    const url = process.env.SUPABASE_URL ?? "";
    const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const read = await page.request.get(
      `${url}/rest/v1/landing_pages?id=eq.${draft.id}&select=id`,
      {
        headers,
      },
    );
    expect(await read.json()).toEqual([]);
    const blocks = await page.request.get(
      `${url}/rest/v1/landing_page_blocks?landing_page_id=eq.${draft.id}&select=id`,
      { headers },
    );
    expect(await blocks.json()).toEqual([]);
    const write = await page.request.post(`${url}/rest/v1/landing_pages`, {
      headers: { ...headers, "Content-Type": "application/json" },
      data: { slug: `uji-${randomUUID().slice(0, 8)}`, title: "Tidak boleh", project_id: SGV_ID },
    });
    expect([401, 403]).toContain(write.status());
  });
});
