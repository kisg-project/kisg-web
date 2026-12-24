import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

test.describe("Shortcut beranda", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("sembunyikan dan urutkan shortcut, tersimpan di akun", async ({ page }) => {
    const owner = await createPortalUser({ role: "owner", prefix: "pintasan" });
    await page.goto("/portal/login");
    await loginViaForm(page, owner);
    await expect(page).toHaveURL("/portal/owner");

    const grid = page.getByRole("list", { name: "Modul owner" });
    await expect(grid.getByRole("link", { name: "Karyawan" })).toBeVisible();

    await page.getByRole("button", { name: "Atur" }).click();
    const dialog = page.getByRole("dialog", { name: "Atur shortcut" });
    await expect(dialog).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByRole("switch", { name: "Tampilkan Karyawan" }).click();
    await dialog.getByRole("button", { name: "Naikkan Jam kerja" }).click();
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Shortcut tersimpan.")).toBeVisible();

    await expect(grid.getByRole("link", { name: "Karyawan" })).toHaveCount(0);
    const labels = await grid.getByRole("link").allInnerTexts();
    expect(labels.indexOf("Jam kerja")).toBeLessThan(labels.indexOf("Titik absensi"));

    await page.reload();
    await expect(grid.getByRole("link", { name: "Karyawan" })).toHaveCount(0);

    const { data } = await adminClient().auth.admin.getUserById(owner.id);
    const prefs = data.user?.user_metadata.portal_shortcuts as
      { order: string[]; hidden: string[] } | undefined;
    expect(prefs?.hidden).toContain("/portal/owner/karyawan");
    expect(prefs?.order.indexOf("/portal/owner/jam-kerja")).toBeLessThan(
      prefs?.order.indexOf("/portal/owner/titik-absensi") ?? -1,
    );

    await page.getByRole("button", { name: "Atur" }).click();
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(dialog).toBeHidden();
  });

  test("shortcut tampil dua baris per halaman, sisanya digeser, header tanpa blur", async ({
    page,
  }) => {
    const owner = await createPortalUser({ role: "owner", prefix: "pintasan-geser" });
    await page.goto("/portal/login");
    await loginViaForm(page, owner);
    await expect(page).toHaveURL("/portal/owner");

    await expect(page.getByRole("banner")).toHaveCSS("backdrop-filter", "none");

    const grid = page.getByRole("list", { name: "Modul owner" });
    await expect(grid.getByRole("link").first()).toBeVisible();
    const total = await grid.getByRole("link").count();
    expect(total).toBeGreaterThan(8);

    const inView = () =>
      grid.evaluate((list) => {
        const box = list.getBoundingClientRect();
        return Array.from(list.querySelectorAll("a"))
          .filter((link) => {
            const rect = link.getBoundingClientRect();
            return rect.left >= box.left - 1 && rect.right <= box.right + 1;
          })
          .map((link) => link.innerText.trim());
      });

    const firstPage = await inView();
    expect(firstPage).toHaveLength(8);
    const rows = await grid.evaluate(
      (list) => new Set(Array.from(list.querySelectorAll("li")).map((item) => item.offsetTop)).size,
    );
    expect(rows).toBe(2);

    await grid.evaluate((list) => {
      list.scrollLeft = list.clientWidth;
    });
    await expect.poll(async () => (await inView())[0]).not.toBe(firstPage[0]);
    expect(await inView()).not.toContain(firstPage[0]);

    await page.setViewportSize({ width: 820, height: 1180 });
    await grid.evaluate((list) => {
      list.scrollLeft = 0;
    });
    await expect.poll(async () => (await inView()).length).toBe(Math.min(total, 12));
  });
});
