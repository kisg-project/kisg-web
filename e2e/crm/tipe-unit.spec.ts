import { randomInt, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

async function seedProject() {
  const slug = `uji-tipe-${randomUUID().slice(0, 6)}`;
  const name = `Proyek Tipe ${slug.slice(-6)}`;
  const { data, error } = await adminClient()
    .from("projects")
    .insert({ slug, name, status: "tersedia", content_status: "terbit", sort_order: 960 })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, slug, name };
}

async function typeRow(projectId: string) {
  const { data } = await adminClient()
    .from("unit_types")
    .select(
      "id, slug, name, land_area, building_area, bedrooms, price_from, show_price, specs, floor_plan_path, floor_plan_width, floor_plan_height, deleted_at",
    )
    .eq("project_id", projectId)
    .maybeSingle();
  return data;
}

async function floorPlanPng(): Promise<Buffer> {
  return sharp({
    create: { width: 1000, height: 700, channels: 3, background: { r: 245, g: 245, b: 240 } },
  })
    .png()
    .toBuffer();
}

async function chooseProject(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name: "Tambah tipe unit" });
  await dialog.getByRole("combobox", { name: "Proyek" }).click();
  await page.getByRole("option", { name, exact: true }).click();
}

test.describe("Tipe unit", () => {
  test("manajer menambah tipe dengan spesifikasi dan denah, lalu tampil di website", async ({
    browser,
  }) => {
    const project = await seedProject();
    const typeName = `Tipe ${String(randomInt(100, 999))}/${String(randomInt(100, 999))}`;
    const context = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const page = await context.newPage();
    await page.goto("/portal/crm/unit");
    await page.getByRole("link", { name: "Tipe unit" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Tipe unit" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Tambah tipe" }).click();
    const dialog = page.getByRole("dialog", { name: "Tambah tipe unit" });
    await chooseProject(page, project.name);
    await dialog.getByRole("button", { name: "Simpan tipe" }).click();
    await expect(dialog.getByText("Isi nama tipe.")).toBeVisible();

    await dialog.getByLabel("Nama tipe").fill(typeName);
    await dialog.getByLabel("Luas tanah (m2)").fill("60");
    await dialog.getByLabel("Luas bangunan (m2)").fill("36");
    await dialog.getByLabel("Kamar tidur").fill("2");
    await dialog.getByLabel("Kamar mandi").fill("1");
    await dialog.getByLabel("Harga mulai (Rp, opsional)").fill("575000000");
    await dialog.getByRole("button", { name: "Tambah spesifikasi" }).click();
    await dialog.getByLabel("Bagian 1").fill("Pondasi");
    await dialog.getByLabel("Material 1").fill("Batu kali");
    await dialog.getByRole("button", { name: "Tambah spesifikasi" }).click();
    await dialog.getByLabel("Bagian 2").fill("Atap");
    await dialog.getByLabel("Material 2").fill("Rangka baja ringan");
    await dialog.getByLabel("Fasilitas unit (satu per baris)").fill("Carport\n\nTaman depan");
    await dialog.getByLabel("Harga sudah termasuk (satu per baris)").fill("Biaya notaris");
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan tipe" }).click();
    await expect(page.getByText("Tipe unit ditambahkan.")).toBeVisible();

    const saved = await typeRow(project.id);
    expect(saved).toMatchObject({
      name: typeName,
      land_area: 60,
      building_area: 36,
      bedrooms: 2,
      price_from: 575_000_000,
      show_price: true,
      floor_plan_path: null,
    });
    expect(saved?.slug).toMatch(/^tipe-\d+-\d+$/);
    expect(saved?.specs).toEqual({
      features: ["Carport", "Taman depan"],
      materials: [
        { label: "Pondasi", value: "Batu kali" },
        { label: "Atap", value: "Rangka baja ringan" },
      ],
      price_includes: ["Biaya notaris"],
      price_excludes: [],
    });

    const card = page.getByRole("listitem", { name: `Tipe ${typeName}` });
    await card.getByRole("button").click();
    const detail = page.getByRole("dialog", { name: `Tipe ${typeName}` });
    await expect(detail.getByText("Rangka baja ringan")).toBeVisible();
    await expect(detail.getByText("Belum ada denah.")).toBeVisible();
    const chooser = page.waitForEvent("filechooser");
    await detail.getByRole("button", { name: "Unggah denah" }).click();
    await (
      await chooser
    ).setFiles({ name: "denah.png", mimeType: "image/png", buffer: await floorPlanPng() });
    await expect(page.getByText("Denah tersimpan.")).toBeVisible();
    await expect(detail.getByRole("img", { name: `Denah ${typeName}` })).toBeVisible();
    const withPlan = await typeRow(project.id);
    expect(withPlan?.floor_plan_path).toMatch(
      new RegExp(`^denah/${String(saved?.id)}/.+\\.(webp|jpg)$`),
    );
    expect(withPlan).toMatchObject({ floor_plan_width: 1000, floor_plan_height: 700 });
    await expectNoA11yViolations(page);

    const siteContext = await browser.newContext();
    const site = await siteContext.newPage();
    await site.goto(`/proyek/${project.slug}`);
    const section = site.getByRole("region", { name: typeName });
    await expect(section.getByRole("img", { name: `Denah ${typeName}` })).toBeVisible();
    await expect(
      section.getByRole("definition").filter({ hasText: "Rangka baja ringan" }),
    ).toBeVisible();
    await expect(
      section.getByRole("list", { name: "Fasilitas" }).getByText("Taman depan"),
    ).toBeVisible();
    await expectNoA11yViolations(site);
    await siteContext.close();

    await detail.getByRole("button", { name: "Hapus denah" }).click();
    await page
      .getByRole("dialog", { name: `Hapus denah ${typeName}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText("Denah dihapus.")).toBeVisible();
    expect((await typeRow(project.id))?.floor_plan_path).toBeNull();
    await context.close();
  });

  test("tipe yang dipakai unit tidak bisa dihapus dan marketing hanya bisa melihat", async ({
    browser,
  }) => {
    const project = await seedProject();
    const name = `Tipe Uji ${String(randomInt(100, 999))}`;
    const { data: type, error } = await adminClient()
      .from("unit_types")
      .insert({
        project_id: project.id,
        slug: `tipe-uji-${String(randomInt(100_000, 999_999))}`,
        name,
        land_area: 72,
        building_area: 45,
        bedrooms: 3,
        bathrooms: 2,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const block = `T${String(randomInt(100, 999))}`;
    await adminClient()
      .from("units")
      .insert({
        project_id: project.id,
        unit_type_id: type.id,
        block,
        number: "1",
        code: `${block}-1`,
        price: 650_000_000,
      });

    const managerContext = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await managerContext.newPage();
    await manager.goto("/portal/crm/tipe-unit");
    await manager
      .getByRole("listitem", { name: `Tipe ${name}` })
      .getByRole("button")
      .click();
    const detail = manager.getByRole("dialog", { name: `Tipe ${name}` });
    await detail.getByRole("button", { name: "Hapus tipe" }).click();
    const confirm = manager.getByRole("dialog", { name: `Hapus tipe ${name}?` });
    await confirm.getByRole("button", { name: "Ya, hapus" }).click();
    await expect(
      confirm.getByText("Tipe ini masih dipakai unit. Pindahkan unitnya dulu."),
    ).toBeVisible();
    expect((await typeRow(project.id))?.deleted_at).toBeNull();
    await managerContext.close();

    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    await page.goto("/portal/crm/tipe-unit");
    await expect(page.getByRole("heading", { level: 1, name: "Tipe unit" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tambah tipe" })).toHaveCount(0);
    await page
      .getByRole("listitem", { name: `Tipe ${name}` })
      .getByRole("button")
      .click();
    const view = page.getByRole("dialog", { name: `Tipe ${name}` });
    await expect(view.getByText("72 / 45 m2")).toBeVisible();
    await expect(view.getByRole("button", { name: "Unggah denah" })).toHaveCount(0);
    await expectNoA11yViolations(page);

    const upload = await page.request.post("/portal/crm/tipe-unit/denah", {
      multipart: {
        tipe: type.id,
        gambar: { name: "denah.png", mimeType: "image/png", buffer: await floorPlanPng() },
      },
    });
    expect(upload.status()).toBe(403);
    await context.close();
  });
});
