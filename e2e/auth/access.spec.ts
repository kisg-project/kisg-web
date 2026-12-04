import { ROLE_LABELS, type AppRole } from "../../src/config/roles";
import { PORTAL_AREAS, portalAreasFor, ROLE_HOME } from "../../src/config/portal";
import { bottomItems, railItems } from "../../src/config/portal-nav";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

test.describe("Tanpa login", () => {
  for (const area of PORTAL_AREAS) {
    test(`${area.prefix} meminta login`, async ({ page }) => {
      await page.goto(area.prefix);
      await expect(page).toHaveURL(`/portal/login?next=${encodeURIComponent(area.prefix)}`);
    });
  }

  test("robots.txt memblokir portal", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /portal");
  });
});

const ROLES_UNDER_TEST: readonly AppRole[] = [
  "owner",
  "admin",
  "general_manager",
  "marketing_manager",
  "marketing_supervisor",
  "marketing",
  "kpr_officer",
  "site_manager",
  "site_supervisor",
  "finance",
  "finance_manager",
  "hr_staff",
];

for (const role of ROLES_UNDER_TEST) {
  test.describe(`Role ${role}`, () => {
    test.use({ storageState: storageStateFor(role) });

    const allowed = portalAreasFor([role]);
    const denied = PORTAL_AREAS.filter((area) => !area.roles.includes(role));

    test("beranda portal mengarah ke beranda role", async ({ page }) => {
      await page.goto("/portal");
      await expect(page).toHaveURL(ROLE_HOME[role]);
    });

    test("halaman masuk mengarah ke beranda role", async ({ page }) => {
      await page.goto("/portal/login");
      await expect(page).toHaveURL(ROLE_HOME[role]);
    });

    test("menu hanya berisi fitur yang boleh dibuka", async ({ page }) => {
      await page.goto(ROLE_HOME[role]);
      const desktop = (page.viewportSize()?.width ?? 0) >= 1024;
      const nav = page.getByRole("navigation", {
        name: desktop ? "Menu portal" : "Menu portal bawah",
        exact: true,
      });
      const items = desktop ? railItems([role], role) : bottomItems([role], role);
      await expect(nav.getByRole("link")).toHaveCount(items.length);
      for (const item of items) {
        await expect(nav.getByRole("link", { name: item.label, exact: true })).toHaveAttribute(
          "href",
          item.href,
        );
      }
      await expect(page.getByRole("banner").getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("banner")).toContainText(
        /Selamat (pagi|siang|sore|malam), [^!\s][^!]*!/,
      );
      await expect(page.getByRole("banner")).not.toContainText(
        /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
      );
      if (desktop) {
        await expect(page.getByRole("button", { name: "Keluar" })).toBeVisible();
      } else {
        await nav.getByRole("button", { name: "Lainnya" }).click();
        const sheet = page.getByRole("dialog", { name: "Lainnya" });
        await expect(sheet).toBeVisible();
        await page.mouse.click(5, 5);
        await expect(sheet).toBeVisible();
        const shown = new Set(items.map((item) => item.href));
        const more = railItems([role], role).filter((item) => !shown.has(item.href));
        const moreNav = sheet.getByRole("navigation", { name: "Menu lainnya" });
        await expect(moreNav.getByRole("link")).toHaveCount(more.length);
        for (const item of more) {
          await expect(
            moreNav.getByRole("link", { name: item.label, exact: true }),
          ).toHaveAttribute("href", item.href);
        }
        await expect(sheet.getByRole("link", { name: "Akun saya" })).toHaveAttribute(
          "href",
          "/portal/akun",
        );
        await expect(sheet.getByRole("switch", { name: "Mode gelap" })).toBeVisible();
        await expect(sheet.getByRole("button", { name: "Keluar" })).toBeVisible();
        await expectNoA11yViolations(page);
        const grip = await sheet.getByRole("heading", { name: "Lainnya" }).boundingBox();
        if (!grip) throw new Error("Judul sheet Lainnya tidak terlihat.");
        await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
        await page.mouse.down();
        await page.mouse.move(grip.x + grip.width / 2, grip.y + 260, { steps: 8 });
        await page.mouse.up();
        await expect(sheet).toBeHidden();
      }
      await expect(page.getByRole("button", { name: "Buka semua menu" })).toHaveCount(0);
      await expect(
        page.getByRole("list", { name: "Role" }).getByText(ROLE_LABELS[role], { exact: true }),
      ).toBeVisible();
    });

    for (const area of allowed) {
      test(`boleh membuka ${area.prefix}`, async ({ page }) => {
        await page.goto(area.prefix);
        await expect(page).toHaveURL(area.prefix);
        if (ROLE_HOME[role] === area.prefix) {
          await expect(page.getByRole("list", { name: "Role" })).toBeVisible();
        } else {
          await expect(page.getByRole("heading", { level: 1, name: area.label })).toBeVisible();
        }
      });
    }

    for (const area of denied) {
      test(`${area.prefix} tersembunyi: 404 di alamat yang sama, tanpa menu`, async ({
        page,
        consoleErrors,
      }) => {
        await page.goto(area.prefix);
        await expect(page).toHaveURL(area.prefix);
        await expectNotFound(page, consoleErrors);
        await expect(page.getByText("Kode 404")).toBeVisible();
        await expect(page.getByRole("link", { name: "Ke beranda" })).toBeVisible();
        await expect(
          page.getByRole("navigation").getByRole("link", { name: area.label, exact: true }),
        ).toHaveCount(0);
      });
    }
  });
}

test.describe("Tampilan portal", () => {
  const role: AppRole = "owner";
  test.use({ storageState: storageStateFor(role) });

  test("halaman modul aksesibel, responsif, dan tidak diindeks", async ({ page }) => {
    await page.goto(ROLE_HOME[role]);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoA11yViolations(page);
    await expectResponsive(page);
  });

  test("halaman akses ditolak aksesibel", async ({ page }) => {
    await page.goto("/portal/akses-ditolak");
    await expect(page.getByRole("link", { name: "Ke beranda portal", exact: true })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
