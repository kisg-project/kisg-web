import { randomInt } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function loginAs(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function unitOf(code: string) {
  const { data } = await adminClient()
    .from("units")
    .select("id, status, held_by, price, land_area, position")
    .eq("code", code)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

test.describe("Stok unit", () => {
  test("manajer menambah unit, marketing menahan lalu melepasnya", async ({ browser }) => {
    const block = `U${String(randomInt(100, 999))}`;
    const code = `${block}-7`;

    const managerContext = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await managerContext.newPage();
    await manager.goto("/portal/crm/unit");
    await expect(manager.getByRole("heading", { level: 1, name: "Stok unit" })).toBeVisible();
    await expectNoA11yViolations(manager);
    await expectResponsive(manager);
    await manager.getByRole("button", { name: "Tambah unit" }).click();
    const dialog = manager.getByRole("dialog", { name: "Tambah unit" });
    await dialog.getByRole("button", { name: "Simpan unit" }).click();
    await expect(dialog.getByText("Isi blok.")).toBeVisible();
    await expect(dialog.getByText("Isi nomor kavling.")).toBeVisible();
    await dialog.getByLabel("Blok").fill(block.toLowerCase());
    await dialog.getByLabel("Nomor").fill("7");
    await dialog.getByLabel("Luas tanah (m2)").fill("72");
    await dialog.getByLabel("Luas bangunan (m2)").fill("36");
    await dialog.getByLabel("Harga (Rp)").fill("575000000");
    await dialog.getByRole("button", { name: "Simpan unit" }).click();
    await expect(manager.getByText("Unit ditambahkan.")).toBeVisible();
    await expect(manager.getByRole("listitem", { name: `Unit ${code}` })).toBeVisible();
    expect(await unitOf(code)).toMatchObject({
      status: "tersedia",
      price: 575000000,
      land_area: 72,
      position: "standar",
    });

    const first = await createPortalUser({ role: "marketing", prefix: "hold-a" });
    const second = await createPortalUser({ role: "marketing", prefix: "hold-b" });
    const pageA = await loginAs(browser, first);
    await pageA.goto("/portal/crm/unit");
    const cardA = pageA.getByRole("listitem", { name: `Unit ${code}` });
    await cardA.getByRole("button", { name: /^Lihat detail/ }).click();
    const boxA = pageA.getByRole("dialog", { name: `Unit ${code}` });
    await expectNoA11yViolations(pageA);
    await boxA.getByRole("button", { name: `Hold unit ${code}` }).click();
    const hold = pageA.getByRole("dialog", { name: `Hold unit ${code}` });
    await hold.getByLabel("Catatan (opsional)").fill("Konsumen survei besok pagi.");
    await hold.getByRole("button", { name: "Hold unit" }).click();
    await expect(pageA.getByText(new RegExp(`Unit ${code} di-hold \\d+ jam\\.`))).toBeVisible();
    await expect(boxA.getByText(/Di-hold .* sampai/)).toBeVisible();
    expect(await unitOf(code)).toMatchObject({ status: "hold", held_by: first.id });

    const pageB = await loginAs(browser, second);
    await pageB.goto("/portal/crm/unit");
    const cardB = pageB.getByRole("listitem", { name: `Unit ${code}` });
    await expect(cardB.getByText("Hold", { exact: true })).toBeVisible();
    await cardB.getByRole("button", { name: /^Lihat detail/ }).click();
    const boxB = pageB.getByRole("dialog", { name: `Unit ${code}` });
    await expect(boxB.getByText(/Di-hold .* sampai/)).toBeVisible();
    await expect(boxB.getByRole("button", { name: `Hold unit ${code}` })).toHaveCount(0);
    await expect(boxB.getByRole("button", { name: `Lepas hold ${code}` })).toHaveCount(0);

    await pageA.reload();
    await cardA.getByRole("button", { name: /^Lihat detail/ }).click();
    await boxA.getByRole("button", { name: `Lepas hold ${code}` }).click();
    await pageA
      .getByRole("dialog", { name: `Lepas hold ${code}?` })
      .getByRole("button", { name: "Ya, lepas" })
      .click();
    await expect(pageA.getByText(`Unit ${code} tersedia lagi.`)).toBeVisible();
    expect(await unitOf(code)).toMatchObject({ status: "tersedia", held_by: null });

    await managerContext.close();
    await pageA.context().close();
    await pageB.context().close();
  });

  test("hanya owner yang melihat aturan hold, marketing tidak bisa menambah unit", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "stok-lihat" });
    const page = await loginAs(browser, marketing);
    await page.goto("/portal/crm/unit");
    await expect(page.getByRole("button", { name: "Tambah unit" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Aturan hold" })).toHaveCount(0);
    await page.context().close();

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/unit");
    await owner.getByRole("button", { name: "Aturan hold" }).click();
    const rules = owner.getByRole("dialog", { name: "Aturan hold dan booking" });
    await rules.getByLabel("Lama hold (jam)").fill("200");
    await rules.getByRole("button", { name: "Simpan aturan" }).click();
    await expect(rules.getByText("Lama hold maksimal 168 jam (7 hari).")).toBeVisible();
    await rules.getByRole("button", { name: "Batal" }).click();
    await ownerContext.close();
  });
});
