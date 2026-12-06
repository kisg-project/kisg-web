import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

test.describe("Buku tamu show unit", () => {
  test("tamu mengisi buku tamu, lead walk in masuk CRM, form siap untuk tamu berikutnya", async ({
    page,
  }) => {
    const digits = String(randomInt(10_000_000, 99_999_999));
    await page.goto("/buku-tamu/sejahtera-green-village");
    await expect(
      page.getByRole("heading", { level: 1, name: "Buku tamu show unit" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);
    const form = page.getByRole("form", { name: "Form buku tamu" });
    await form.getByRole("button", { name: "Daftar" }).click();
    await expect(form.getByText("Isi nama Anda, minimal 2 huruf.")).toBeVisible();
    await form.getByLabel("Nama").fill("Tamu Show Unit");
    await form.getByLabel("Nomor WhatsApp").fill(`0812${digits}`);
    await form.getByLabel("Tipe atau kebutuhan (opsional)").fill("Tipe 36, rencana KPR.");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Daftar" }).click();
    await expect(
      page.getByText("Terima kasih. Marketing yang bertugas segera menemui Anda."),
    ).toBeVisible();

    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("leads")
          .select("source_kind, source_detail")
          .eq("phone", `+62812${digits}`)
          .maybeSingle();
        return data;
      })
      .toEqual({ source_kind: "walk_in", source_detail: "Buku tamu show unit" });

    await page.getByRole("button", { name: "Isi untuk tamu berikutnya" }).click();
    await expect(page.getByRole("form", { name: "Form buku tamu" }).getByLabel("Nama")).toHaveValue(
      "",
    );
  });

  test("manajer membuka tautan buku tamu dari CRM, slug yang tidak ada 404", async ({
    browser,
    page,
    consoleErrors,
  }) => {
    const context = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await context.newPage();
    await manager.goto("/portal/crm");
    await manager.getByRole("link", { name: "Buku tamu" }).click();
    await expect(manager).toHaveURL("/portal/crm/buku-tamu");
    const item = manager.getByRole("listitem", { name: /Buku tamu Sejahtera Green Village/ });
    await expect(item).toBeVisible();
    await expect(
      item.getByRole("img", { name: "QR buku tamu Sejahtera Green Village" }),
    ).toBeVisible();
    await expect(item.locator("svg path").first()).toBeAttached();
    const download = manager.waitForEvent("download");
    await item
      .getByRole("button", { name: "Unduh poster QR buku tamu Sejahtera Green Village" })
      .click();
    const poster = await download;
    expect(poster.suggestedFilename()).toBe("qr-buku-tamu-sejahtera-green-village.pdf");
    const bytes = await readFile(await poster.path());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    await expectNoA11yViolations(manager);
    await context.close();

    await page.goto("/buku-tamu/tidak-ada");
    await expectNotFound(page, consoleErrors);
  });
});
