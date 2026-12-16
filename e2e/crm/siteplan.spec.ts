import { randomInt, randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

async function siteplanPng(): Promise<Buffer> {
  return sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 226, g: 240, b: 233 } },
  })
    .png()
    .toBuffer();
}

async function seedProject() {
  const slug = `uji-siteplan-${randomUUID().slice(0, 6)}`;
  const name = `Proyek ${slug}`;
  const { data: project, error } = await adminClient()
    .from("projects")
    .insert({ slug, name, status: "tersedia" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const block = `S${String(randomInt(100, 999))}`;
  const codes = [`${block}-1`, `${block}-2`];
  const { error: unitError } = await adminClient()
    .from("units")
    .insert(
      codes.map((code, index) => ({
        project_id: project.id,
        block,
        number: String(index + 1),
        code,
        price: 600_000_000 + index * 10_000_000,
      })),
    );
  if (unitError) throw new Error(unitError.message);
  return { id: project.id, name, codes };
}

async function siteplanOf(projectId: string) {
  const { data } = await adminClient()
    .from("projects")
    .select("siteplan_path, siteplan_width, siteplan_height")
    .eq("id", projectId)
    .single();
  return data;
}

async function pointsOf(code: string) {
  const { data } = await adminClient()
    .from("units")
    .select("siteplan_points")
    .eq("code", code)
    .is("deleted_at", null)
    .single();
  return data?.siteplan_points as [number, number][] | null;
}

async function tapCorners(page: Page, image: Locator, corners: [number, number][]) {
  const box = await image.boundingBox();
  if (!box) throw new Error("Gambar siteplan tidak terlihat.");
  for (const [x, y] of corners) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  }
}

async function uploadSiteplan(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Unggah siteplan" }).click();
  await (await chooser).setFiles(file);
}

async function chooseUnit(page: Page, option: string) {
  await page.getByRole("combobox", { name: "Unit" }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test.describe("Siteplan", () => {
  test("manajer mengunggah siteplan, menandai kavling, lalu kavling dibuka dari peta", async ({
    browser,
  }) => {
    const project = await seedProject();
    const [first, second] = project.codes as [string, string];
    const context = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const page = await context.newPage();

    await page.goto(`/portal/crm/siteplan?proyek=${project.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Siteplan" })).toBeVisible();
    await expect(page.getByText("Siteplan belum diunggah")).toBeVisible();
    await page.getByRole("link", { name: "Atur siteplan" }).click();
    await expect(page).toHaveURL(new RegExp(`/portal/crm/siteplan/atur\\?proyek=${project.id}`));
    await expect(page.getByRole("heading", { level: 1, name: "Atur siteplan" })).toBeVisible();

    await uploadSiteplan(page, {
      name: "siteplan.png",
      mimeType: "image/png",
      buffer: await siteplanPng(),
    });
    await expect(page.getByText("Siteplan tersimpan.")).toBeVisible();
    const image = page.getByRole("img", { name: `Siteplan ${project.name}` });
    await expect(image).toBeVisible();
    const stored = await siteplanOf(project.id);
    expect(stored?.siteplan_path).toMatch(new RegExp(`^siteplan/${project.id}/.+\\.(webp|jpg)$`));
    expect(stored).toMatchObject({ siteplan_width: 1200, siteplan_height: 800 });
    await expectNoA11yViolations(page);

    await chooseUnit(page, first);
    await expect(page.getByRole("button", { name: "Simpan kavling" })).toBeDisabled();
    await tapCorners(page, image, [
      [0.1, 0.1],
      [0.3, 0.1],
      [0.3, 0.4],
      [0.1, 0.4],
    ]);
    await expect(page.getByText(`Ketuk sudut kavling ${first} berurutan. 4 titik.`)).toBeVisible();
    await page.getByRole("button", { name: "Batalkan titik" }).click();
    await expect(page.getByText(`Ketuk sudut kavling ${first} berurutan. 3 titik.`)).toBeVisible();
    await tapCorners(page, image, [[0.1, 0.4]]);
    await page.getByRole("button", { name: "Simpan kavling" }).click();
    await expect(page.getByText(`Kavling ${first} tersimpan.`)).toBeVisible();
    const firstPoints = await pointsOf(first);
    expect(firstPoints).toHaveLength(4);
    expect(firstPoints?.[0]?.[0]).toBeCloseTo(0.1, 1);
    expect(firstPoints?.[2]?.[1]).toBeCloseTo(0.4, 1);

    await expect(page.getByText(`Ketuk sudut kavling ${second} berurutan. 0 titik.`)).toBeVisible();
    await tapCorners(page, image, [
      [0.5, 0.1],
      [0.7, 0.1],
      [0.6, 0.4],
    ]);
    await page.getByRole("button", { name: "Simpan kavling" }).click();
    await expect(page.getByText(`Kavling ${second} tersimpan.`)).toBeVisible();
    expect(await pointsOf(second)).toHaveLength(3);
    await expect(page.getByText("2 dari 2 unit sudah ditandai.")).toBeVisible();

    await expect(page.getByRole("link", { name: "Lihat siteplan" })).toHaveAttribute(
      "href",
      `/portal/crm/siteplan?proyek=${project.id}`,
    );
    await page.goto(`/portal/crm/siteplan?proyek=${project.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Siteplan" })).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Keterangan warna siteplan" }).getByText("Tersedia"),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);
    await page.getByRole("button", { name: `Unit ${first}, Tersedia` }).click();
    const detail = page.getByRole("dialog", { name: `Unit ${first}` });
    await expect(detail.getByText("Rp 600.000.000")).toBeVisible();
    await expect(detail.getByRole("button", { name: `Hold unit ${first}` })).toBeVisible();
    await expectNoA11yViolations(page);
    await detail.getByRole("button", { name: "Tutup" }).click();
    await expect(detail).toBeHidden();

    await page.getByRole("link", { name: "Atur siteplan" }).click();
    await chooseUnit(page, `${second}, sudah ditandai`);
    await page.getByRole("button", { name: "Hapus tanda" }).click();
    await page
      .getByRole("dialog", { name: `Hapus tanda ${second}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText(`Tanda ${second} dihapus.`)).toBeVisible();
    expect(await pointsOf(second)).toBeNull();
    await context.close();
  });

  test("gambar bukan siteplan ditolak dan marketing hanya bisa melihat", async ({ browser }) => {
    const project = await seedProject();
    const managerContext = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await managerContext.newPage();
    await manager.goto(`/portal/crm/siteplan/atur?proyek=${project.id}`);
    await uploadSiteplan(manager, {
      name: "catatan.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("bukan gambar"),
    });
    await expect(
      manager.getByRole("alert").filter({ hasText: "Format file tidak didukung" }),
    ).toBeVisible();
    expect((await siteplanOf(project.id))?.siteplan_path).toBeNull();
    await managerContext.close();

    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    await page.goto(`/portal/crm/siteplan?proyek=${project.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Siteplan" })).toBeVisible();
    await expect(
      page.getByText("Siteplan muncul setelah diunggah manajer marketing."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Atur siteplan" })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.goto("/portal/crm/siteplan/atur");
    await expect(
      page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();

    const upload = await page.request.post("/portal/crm/siteplan/gambar", {
      multipart: {
        proyek: project.id,
        gambar: { name: "siteplan.png", mimeType: "image/png", buffer: await siteplanPng() },
      },
    });
    expect(upload.status()).toBe(403);
    expect((await siteplanOf(project.id))?.siteplan_path).toBeNull();
    await context.close();
  });
});
