import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { createPortalUser, setUserActive, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function cardOf(userId: string) {
  const { data } = await adminClient()
    .from("employee_profiles")
    .select("nip, card_token, rfid_uid")
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("Profil kerja tidak ditemukan.");
  return data;
}

async function holdPositions(userId: string, codes: string[]) {
  const supabase = adminClient();
  const [{ data: positions }, { data: held }] = await Promise.all([
    supabase.from("positions").select("id").in("code", codes),
    supabase
      .from("position_holders")
      .select("position_id")
      .eq("user_id", userId)
      .is("ended_at", null),
  ]);
  expect(positions ?? []).toHaveLength(codes.length);
  const current = new Set((held ?? []).map((row) => row.position_id));
  const rows = (positions ?? [])
    .filter((position) => !current.has(position.id))
    .map((position) => ({ position_id: position.id, user_id: userId }));
  if (rows.length === 0) return;
  const { error } = await supabase.from("position_holders").insert(rows);
  if (error) throw new Error(error.message);
}

async function login(page: Page, user: TestUser) {
  await page.context().clearCookies();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

test.describe("Kartu pegawai (HR)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("kartu memuat jabatan utama, PDF terunduh, UID RFID tersimpan, terbit ulang membatalkan QR lama", async ({
    page,
    consoleErrors,
  }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-kartu" });
    await holdPositions(employee.id, ["manajer_keuangan", "marketing"]);
    const before = await cardOf(employee.id);

    await page.goto(`/portal/owner/karyawan/${employee.id}`);
    const panel = page.getByRole("region", { name: "Kartu pegawai" });
    const card = panel.getByRole("figure", { name: `Kartu pegawai ${employee.fullName}` });
    await expect(card.getByText(employee.fullName)).toBeVisible();
    await expect(card.getByText(before.nip)).toBeVisible();
    await expect(card.getByText("Marketing", { exact: true }).first()).toBeVisible();
    await expect(card.getByText("Manajer Keuangan")).toHaveCount(0);
    await expect(
      card.getByRole("img", { name: `QR verifikasi kartu ${employee.fullName}` }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Unduh kartu PDF" }).click();
    const pdf = await download;
    expect(pdf.suggestedFilename()).toBe(`kartu-pegawai-${before.nip.toLowerCase()}.pdf`);
    const bytes = await readFile(await pdf.path());
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.toString("latin1")).toContain("Marketing");
    expect(bytes.toString("latin1")).not.toContain("Manajer Keuangan");

    await panel.getByRole("button", { name: "UID RFID" }).click();
    const form = page.getByRole("form", { name: "UID RFID kartu" });
    await form.getByLabel("UID RFID").fill("bukan uid");
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(
      form.getByText("UID RFID berisi 8 sampai 20 karakter 0 sampai 9 atau A sampai F."),
    ).toBeVisible();
    await form.getByLabel("UID RFID").fill("04:a1:b2:c3");
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("UID RFID disimpan.")).toBeVisible();
    await expect.poll(async () => (await cardOf(employee.id)).rfid_uid).toBe("04A1B2C3");

    await page.goto(`/verifikasi/karyawan/${before.card_token}`);
    await expect(page.getByRole("status")).toContainText("Kartu asli.");
    await expect(page.getByText(employee.fullName)).toBeVisible();
    await expect(page.getByText("Marketing", { exact: true }).first()).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.goto(`/portal/owner/karyawan/${employee.id}`);
    await page
      .getByRole("region", { name: "Kartu pegawai" })
      .getByRole("button", { name: "Terbitkan ulang" })
      .click();
    const confirm = page.getByRole("dialog", {
      name: `Terbitkan ulang kartu ${employee.fullName}?`,
    });
    await confirm.getByRole("button", { name: "Ya, terbitkan ulang" }).click();
    await expect(page.getByText("Kartu pegawai diterbitkan ulang.")).toBeVisible();
    await expect
      .poll(async () => (await cardOf(employee.id)).card_token)
      .not.toBe(before.card_token);
    const after = await cardOf(employee.id);
    expect(after.nip).toBe(before.nip);

    await page.goto(`/verifikasi/karyawan/${before.card_token}`);
    await expectNotFound(page, consoleErrors);
    await page.goto(`/verifikasi/karyawan/${after.card_token}`);
    await expect(page.getByRole("status")).toContainText("Kartu asli.");
  });

  test("kartu karyawan nonaktif tidak berlaku dan token asing 404", async ({
    page,
    consoleErrors,
  }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-kartu-off" });
    const { card_token } = await cardOf(employee.id);
    await setUserActive(employee.id, false);

    await page.context().clearCookies();
    await page.goto(`/verifikasi/karyawan/${card_token}`);
    await expect(page.getByRole("status")).toContainText("Kartu tidak berlaku.");
    await expect(page.getByText(employee.fullName)).toBeVisible();
    await expectNoA11yViolations(page);

    await page.goto("/verifikasi/karyawan/bukan-token");
    await expectNotFound(page, consoleErrors);
  });
});

test.describe("Kartu pegawai (mandiri)", () => {
  test("karyawan melihat dan mengunduh kartunya tanpa tombol HR", async ({ page }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-kartu-diri" });
    await login(page, employee);
    await page.goto("/portal/akun/data-karyawan");
    const panel = page.getByRole("region", { name: "Kartu pegawai" });
    await expect(panel.getByRole("button", { name: "Unduh kartu PDF" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Terbitkan ulang" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "UID RFID" })).toHaveCount(0);
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Unduh kartu PDF" }).click();
    expect((await download).suggestedFilename()).toMatch(/^kartu-pegawai-.+\.pdf$/);
  });
});
