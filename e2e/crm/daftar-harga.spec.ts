import { randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function fakeCamera(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const context = canvas.getContext("2d");
      const draw = () => {
        if (!context) return;
        context.fillStyle = "#556677";
        context.fillRect(0, 0, 640, 640);
        context.fillStyle = "#e8c3a0";
        context.beginPath();
        context.arc(320, 300, 170, 0, Math.PI * 2);
        context.fill();
        requestAnimationFrame(draw);
      };
      draw();
      return Promise.resolve(canvas.captureStream(15));
    };
  });
}

async function login(browser: Browser, user: TestUser, camera = false): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  if (camera) await fakeCamera(page);
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function seed() {
  const suffix = randomUUID().slice(0, 6);
  const name = `Proyek Harga ${suffix}`;
  const db = adminClient();
  const { data: project, error } = await db
    .from("projects")
    .insert({ slug: `uji-harga-${suffix}`, name, status: "tersedia", sort_order: 970 })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const typeName = `Tipe Harga ${suffix}`;
  const { data: type, error: typeError } = await db
    .from("unit_types")
    .insert({
      project_id: project.id,
      slug: `tipe-harga-${suffix}`,
      name: typeName,
      land_area: 60,
      building_area: 36,
      bedrooms: 2,
      bathrooms: 1,
      price_from: 400_000_000,
    })
    .select("id")
    .single();
  if (typeError) throw new Error(typeError.message);
  const units = [
    { code: "A-1", status: "tersedia", position: "standar", excess: 0 },
    { code: "A-2", status: "tersedia", position: "hook", excess: 10 },
    { code: "A-3", status: "booking", position: "standar", excess: 0 },
  ] as const;
  const { error: unitError } = await db.from("units").insert(
    units.map((unit) => ({
      project_id: project.id,
      unit_type_id: type.id,
      block: "A",
      number: unit.code.slice(2),
      code: unit.code,
      price: 400_000_000,
      status: unit.status,
      position: unit.position,
      excess_land_area: unit.excess,
    })),
  );
  if (unitError) throw new Error(unitError.message);
  return { projectId: project.id, name, typeId: type.id, typeName };
}

async function unitPrices(projectId: string) {
  const { data } = await adminClient()
    .from("units")
    .select("code, price")
    .eq("project_id", projectId)
    .order("code");
  return Object.fromEntries((data ?? []).map((row) => [row.code, row.price]));
}

async function priceList(projectId: string, version: number) {
  const { data } = await adminClient()
    .from("price_lists")
    .select("id, status, name, hook_surcharge, excess_land_price, effective_at")
    .eq("project_id", projectId)
    .eq("version", version)
    .maybeSingle();
  return data;
}

async function createDraft(
  page: Page,
  data: Awaited<ReturnType<typeof seed>>,
  options: { name: string; date?: string; price: string },
) {
  await page.getByRole("button", { name: "Buat daftar harga" }).click();
  const dialog = page.getByRole("dialog", { name: "Buat daftar harga" });
  await dialog.getByRole("combobox", { name: "Proyek" }).click();
  await page.getByRole("option", { name: data.name, exact: true }).click();
  await dialog.getByLabel("Nama daftar harga").fill(options.name);
  if (options.date) await dialog.getByLabel("Berlaku mulai").fill(options.date);
  await dialog.getByLabel(`Harga ${data.typeName}`).fill(options.price);
  return dialog;
}

test.describe("Daftar harga", () => {
  test("manajer mengajukan daftar harga, owner menyetujui, harga unit tersedia ikut berubah", async ({
    browser,
  }) => {
    const data = await seed();
    const manager = await createPortalUser({ role: "marketing_manager", prefix: "manajer-harga" });
    const page = await login(browser, manager);
    await page.goto("/portal/crm/unit");
    await page.getByRole("link", { name: "Daftar harga" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Daftar harga" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    const dialog = await createDraft(page, data, { name: "x", price: "450000000" });
    await dialog.getByRole("button", { name: "Simpan draf" }).click();
    await expect(dialog.getByText("Nama daftar harga minimal 3 huruf.")).toBeVisible();
    await dialog.getByLabel("Nama daftar harga").fill("Harga Januari");
    await dialog.getByLabel("Tambahan hook").fill("20000000");
    await dialog.getByLabel("Kelebihan tanah per m2").fill("2000000");
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan draf" }).click();
    await expect(page.getByText("Draf daftar harga dibuat.")).toBeVisible();
    const draft = await priceList(data.projectId, 1);
    expect(draft).toMatchObject({
      status: "draf",
      name: "Harga Januari",
      hook_surcharge: 20_000_000,
      excess_land_price: 2_000_000,
    });
    const { data: items } = await adminClient()
      .from("price_list_items")
      .select("unit_type_id, base_price")
      .eq("price_list_id", draft?.id ?? "");
    expect(items).toEqual([{ unit_type_id: data.typeId, base_price: 450_000_000 }]);

    const section = page.getByRole("region", { name: data.name });
    await section.getByRole("listitem", { name: "Versi 1" }).getByRole("button").first().click();
    const detail = page.getByRole("dialog", { name: "Daftar harga versi 1" });
    await expect(detail.getByText("Perubahan harga unit (2)")).toBeVisible();
    await detail.getByRole("button", { name: "Ajukan persetujuan" }).click();
    await page
      .getByRole("dialog", { name: "Ajukan persetujuan versi 1?" })
      .getByRole("button", { name: "Ya, ajukan" })
      .click();
    await expect(page.getByText("Daftar harga diajukan ke Direktur Utama.")).toBeVisible();
    expect((await priceList(data.projectId, 1))?.status).toBe("menunggu");
    expect(await unitPrices(data.projectId)).toEqual({
      "A-1": 400_000_000,
      "A-2": 400_000_000,
      "A-3": 400_000_000,
    });

    const owner = await createPortalUser({ role: "owner", prefix: "owner-harga" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Daftar harga ${data.name} versi 1` });
    await expect(
      card.getByText(`${data.typeName}: Rp 400.000.000 menjadi Rp 450.000.000`),
    ).toBeVisible();
    await expect(card.getByText("2 unit tersedia berubah harga.")).toBeVisible();
    await expectNoA11yViolations(ownerPage);
    await card.getByRole("button", { name: "Setujui" }).click();
    await ownerPage
      .getByRole("dialog", { name: "Setujui pengajuan" })
      .getByRole("button", { name: "Setujui" })
      .click();
    await ownerPage
      .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(ownerPage.getByText("Pengajuan disetujui.")).toBeVisible();
    await ownerPage.context().close();

    expect((await priceList(data.projectId, 1))?.status).toBe("berlaku");
    expect(await unitPrices(data.projectId)).toEqual({
      "A-1": 450_000_000,
      "A-2": 490_000_000,
      "A-3": 400_000_000,
    });
    const { data: type } = await adminClient()
      .from("unit_types")
      .select("price_from")
      .eq("id", data.typeId)
      .single();
    expect(type?.price_from).toBe(450_000_000);
    const { count } = await adminClient()
      .from("unit_price_history")
      .select("id", { count: "exact", head: true })
      .eq("price_list_id", draft?.id ?? "");
    expect(count).toBe(2);
    await expect
      .poll(async () => {
        const { data: notice } = await adminClient()
          .from("notifications")
          .select("title")
          .eq("user_id", manager.id)
          .eq("kind", "daftar_harga_diputuskan");
        return (notice ?? []).map((item) => item.title);
      })
      .toContain("Daftar harga versi 1 disetujui");

    await page.reload();
    await expect(
      section.getByRole("listitem", { name: "Versi 1" }).getByText("Berlaku", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Riwayat harga unit" }).getByText(`A-2, ${data.name}`),
    ).toBeVisible();
    await page.context().close();
  });

  test("owner menjadwalkan harga, harga berlaku saat tanggalnya tiba, draf bisa dibatalkan, marketing hanya melihat", async ({
    browser,
  }) => {
    const data = await seed();
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/daftar-harga");
    const dialog = await createDraft(page, data, {
      name: "Harga Maret",
      date: wibDate(5),
      price: "470000000",
    });
    await dialog.getByRole("button", { name: "Simpan draf" }).click();
    await expect(page.getByText("Draf daftar harga dibuat.")).toBeVisible();

    const section = page.getByRole("region", { name: data.name });
    await section.getByRole("listitem", { name: "Versi 1" }).getByRole("button").first().click();
    const detail = page.getByRole("dialog", { name: "Daftar harga versi 1" });
    await detail.getByRole("button", { name: "Setujui dan terbitkan" }).click();
    await page
      .getByRole("dialog", { name: "Setujui dan terbitkan versi 1?" })
      .getByRole("button", { name: "Ya, terbitkan" })
      .click();
    await expect(
      page.getByText("Daftar harga disetujui dan menunggu tanggal berlaku."),
    ).toBeVisible();
    const scheduled = await priceList(data.projectId, 1);
    expect(scheduled?.status).toBe("disetujui");
    expect((await unitPrices(data.projectId))["A-1"]).toBe(400_000_000);
    await page.reload();
    await expect(
      section.getByRole("listitem", { name: "Versi 1" }).getByText("Terjadwal", { exact: true }),
    ).toBeVisible();

    await adminClient()
      .from("price_lists")
      .update({ effective_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", scheduled?.id ?? "");
    const { data: applied } = await adminClient().rpc("apply_due_price_lists");
    expect(applied).toBeGreaterThanOrEqual(2);
    expect(await unitPrices(data.projectId)).toEqual({
      "A-1": 470_000_000,
      "A-2": 470_000_000,
      "A-3": 400_000_000,
    });
    expect((await priceList(data.projectId, 1))?.status).toBe("berlaku");

    await page.reload();
    await createDraft(page, data, { name: "Harga April", price: "480000000" });
    await page
      .getByRole("dialog", { name: "Buat daftar harga" })
      .getByRole("button", { name: "Simpan draf" })
      .click();
    await expect(page.getByText("Draf daftar harga dibuat.")).toBeVisible();
    await section.getByRole("listitem", { name: "Versi 2" }).getByRole("button").first().click();
    await page
      .getByRole("dialog", { name: "Daftar harga versi 2" })
      .getByRole("button", { name: "Batalkan" })
      .click();
    await page
      .getByRole("dialog", { name: "Batalkan daftar harga versi 2?" })
      .getByRole("button", { name: "Ya, batalkan" })
      .click();
    await expect(page.getByText("Daftar harga dibatalkan.")).toBeVisible();
    expect((await priceList(data.projectId, 2))?.status).toBe("dibatalkan");
    expect((await unitPrices(data.projectId))["A-1"]).toBe(470_000_000);
    await context.close();

    const marketingContext = await browser.newContext({
      storageState: storageStateFor("marketing"),
    });
    const marketing = await marketingContext.newPage();
    await marketing.goto("/portal/crm/daftar-harga");
    await expect(marketing.getByRole("heading", { level: 1, name: "Daftar harga" })).toBeVisible();
    await expect(marketing.getByRole("button", { name: "Buat daftar harga" })).toHaveCount(0);
    const marketingSection = marketing.getByRole("region", { name: data.name });
    await marketingSection
      .getByRole("listitem", { name: "Versi 1" })
      .getByRole("button")
      .first()
      .click();
    const view = marketing.getByRole("dialog", { name: "Daftar harga versi 1" });
    await expect(view.getByText(data.typeName)).toBeVisible();
    await expect(view.getByRole("button", { name: "Batalkan" })).toHaveCount(0);
    await expectNoA11yViolations(marketing);
    await marketingContext.close();
  });
});
