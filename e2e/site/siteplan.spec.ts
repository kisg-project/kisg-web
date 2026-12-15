import { randomInt, randomUUID } from "node:crypto";
import sharp from "sharp";
import { adminClient } from "../fixtures/supabase";
import { expect, expectNoA11yViolations, expectResponsive, test } from "../fixtures/test";

async function publishedProjectWithSiteplan() {
  const slug = `uji-siteplan-web-${randomUUID().slice(0, 6)}`;
  const name = `Perumahan Uji ${slug.slice(-6)}`;
  const admin = adminClient();
  const { data: project, error } = await admin
    .from("projects")
    .insert({ slug, name, status: "tersedia", content_status: "terbit", sort_order: 900 })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const path = `siteplan/${project.id}/uji.png`;
  const png = await sharp({
    create: { width: 1000, height: 600, channels: 3, background: { r: 226, g: 240, b: 233 } },
  })
    .png()
    .toBuffer();
  const upload = await admin.storage
    .from("public-assets")
    .upload(path, png, { contentType: "image/png", upsert: true });
  if (upload.error) throw new Error(upload.error.message);
  await admin
    .from("projects")
    .update({ siteplan_path: path, siteplan_width: 1000, siteplan_height: 600 })
    .eq("id", project.id);
  const block = `W${String(randomInt(100, 999))}`;
  const open = `${block}-1`;
  const sold = `${block}-2`;
  const { error: unitError } = await admin.from("units").insert([
    {
      project_id: project.id,
      block,
      number: "1",
      code: open,
      price: 575_000_000,
      land_area: 72,
      building_area: 36,
      status: "tersedia",
      hold_note: "Catatan internal yang tidak boleh tampil.",
      siteplan_points: [
        [0.1, 0.1],
        [0.3, 0.1],
        [0.3, 0.4],
        [0.1, 0.4],
      ],
    },
    {
      project_id: project.id,
      block,
      number: "2",
      code: sold,
      price: 590_000_000,
      status: "terjual",
      siteplan_points: [
        [0.5, 0.1],
        [0.7, 0.1],
        [0.7, 0.4],
        [0.5, 0.4],
      ],
    },
  ]);
  if (unitError) throw new Error(unitError.message);
  return { slug, name, open, sold };
}

test.describe("Siteplan proyek di website", () => {
  test("pengunjung membuka kavling dari siteplan dan bertanya lewat WhatsApp", async ({ page }) => {
    const project = await publishedProjectWithSiteplan();
    await page.goto(`/proyek/${project.slug}`);
    await expect(page.getByRole("heading", { level: 2, name: "Siteplan" })).toBeVisible();
    await expect(page.getByRole("img", { name: `Siteplan ${project.name}` })).toBeVisible();
    await expect(page.getByText("Catatan internal yang tidak boleh tampil.")).toHaveCount(0);
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: `Unit ${project.open}, Tersedia` }).click();
    const open = page.getByRole("dialog", { name: `Unit ${project.open}` });
    await expect(open.getByText("Rp 575.000.000")).toBeVisible();
    await expect(open.getByText("72 / 36 m2")).toBeVisible();
    const ask = open.getByRole("link", { name: "Tanya unit ini" });
    await expect(ask).toHaveAttribute("href", /wa\.me\/\d+\?text=/);
    expect(decodeURIComponent((await ask.getAttribute("href")) ?? "")).toContain(
      `unit ${project.open} di ${project.name}`,
    );
    await expectNoA11yViolations(page);
    await open.getByRole("button", { name: "Tutup" }).click();
    await expect(open).toBeHidden();

    await page.getByRole("button", { name: `Unit ${project.sold}, Terjual` }).click();
    const sold = page.getByRole("dialog", { name: `Unit ${project.sold}` });
    await expect(sold.getByText("Terjual").first()).toBeVisible();
    await expect(sold.getByText("Rp 590.000.000")).toHaveCount(0);
    await expect(sold.getByRole("link", { name: "Tanya unit ini" })).toHaveCount(0);
  });

  test("proyek tanpa siteplan tidak menampilkan bagian siteplan", async ({ page }) => {
    await page.goto("/proyek/sejahtera-residence-tapos");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sejahtera Residence Tapos");
    await expect(page.getByRole("heading", { name: "Siteplan" })).toHaveCount(0);
  });
});
