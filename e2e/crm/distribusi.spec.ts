import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function settingsOf(userId: string) {
  const { data } = await adminClient()
    .from("crm_marketing_settings")
    .select("accepts_leads, weight, daily_quota")
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

test.describe("Pembagian lead: manajer", () => {
  test.use({ storageState: storageStateFor("marketing_manager") });

  test("atur terima lead, bobot, dan kuota harian marketing", async ({ page }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "bagi-lead" });
    await page.goto("/portal/crm");
    await page.getByRole("link", { name: "Pembagian lead" }).click();
    await expect(page).toHaveURL("/portal/crm/distribusi");
    await expect(page.getByRole("heading", { level: 1, name: "Pembagian lead" })).toBeVisible();
    const row = page
      .getByRole("list", { name: "Marketing" })
      .getByRole("listitem", { name: marketing.fullName, exact: true });
    await expect(row).toContainText("Belum clock in");
    await expectNoA11yViolations(page);
    await expectResponsive(page, page.getByRole("main"));

    await row.getByRole("button", { name: `Atur pembagian ${marketing.fullName}` }).click();
    const dialog = page.getByRole("dialog", { name: `Atur ${marketing.fullName}` });
    await dialog.getByRole("switch", { name: "Menerima lead baru" }).click();
    await dialog.getByRole("combobox", { name: "Bobot" }).click();
    await page.getByRole("option", { name: "Bobot 3" }).click();
    await dialog.getByLabel("Kuota per hari").fill("0");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByText("Kuota minimal 1 lead.")).toBeVisible();

    await dialog.getByLabel("Kuota per hari").fill("5");
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Pembagian lead tersimpan.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText("Tidak menerima lead");
    await expect(row).toContainText("0 dari 5 lead hari ini");
    await expect(row).toContainText("Bobot 3");
    expect(await settingsOf(marketing.id)).toEqual({
      accepts_leads: false,
      weight: 3,
      daily_quota: 5,
    });
  });
});

test.describe("Pembagian lead: marketing", () => {
  test("marketing mematikan dan menyalakan terima lead sendiri", async ({ page }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "sakelar-lead" });
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).toHaveURL("/portal/crm");
    const toggle = page.getByRole("switch", { name: "Terima lead baru" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expectNoA11yViolations(page);

    await toggle.click();
    await expect(page.getByText("Lead baru tidak dibagi ke Anda.")).toBeVisible();
    await expect.poll(async () => (await settingsOf(marketing.id))?.accepts_leads).toBe(false);
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-checked", "false");

    await toggle.click();
    await expect(page.getByText("Anda kembali menerima lead baru.")).toBeVisible();
    await expect.poll(async () => (await settingsOf(marketing.id))?.accepts_leads).toBe(true);
    expect((await settingsOf(marketing.id))?.weight).toBe(1);
  });

  test.describe("akses", () => {
    test.use({ storageState: storageStateFor("marketing") });

    test("marketing tidak bisa membuka halaman pembagian lead", async ({ page, consoleErrors }) => {
      await page.goto("/portal/crm/distribusi");
      await expect(page).toHaveURL("/portal/crm/distribusi");
      await expectNotFound(page, consoleErrors);
      await page.goto("/portal/crm");
      await expect(page.getByRole("link", { name: "Pembagian lead" })).toHaveCount(0);
    });
  });
});
