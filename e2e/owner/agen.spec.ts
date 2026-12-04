import { randomInt } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, E2E_PASSWORD, uniqueEmail, type TestUser } from "../factories/users";
import { linkFrom, waitForEmail } from "../fixtures/mailpit";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const INVITE_SUBJECT = "Undangan akun Portal Agen KIS Group";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test.describe.configure({ mode: "serial" });

async function setPortal(enabled: boolean) {
  const { error } = await adminClient()
    .from("agent_settings")
    .update({ enabled, claim_days: 30 })
    .eq("id", true);
  if (error) throw new Error(`Gagal mengatur portal agen: ${error.message}`);
}

function phone(): string {
  return `0813${String(randomInt(10_000_000, 99_999_999))}`;
}

async function createAgent(input: { complete?: boolean } = {}) {
  const user = await createPortalUser({
    role: "agen",
    prefix: "agen",
    complete: input.complete ?? true,
    face: false,
  });
  const { data, error } = await adminClient()
    .from("agents")
    .insert({
      kind: "perorangan",
      name: user.fullName,
      phone: phone(),
      email: user.email,
      user_id: user.id,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat agen: ${error.message}`);
  return { user, agentId: data.id };
}

async function agentLogin(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/agen/login");
  await loginViaForm(page, user);
  return page;
}

test.describe("Portal agen", () => {
  test("portal nonaktif: alamat agen 404 dan agen tidak bisa masuk", async ({ page }) => {
    await setPortal(false);
    await page.goto("/agen/login");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveCount(0);
  });

  test("owner mendaftarkan agen, mengunggah perjanjian, mengundang, lalu agen aktivasi", async ({
    browser,
  }) => {
    await setPortal(false);
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/owner");
    await owner
      .getByRole("link", { name: /Agen dan broker/ })
      .first()
      .click();
    await expect(owner).toHaveURL("/portal/owner/agen");
    await expect(owner.getByRole("heading", { level: 1, name: "Agen dan broker" })).toBeVisible();
    await expect(owner.getByRole("heading", { name: "Portal agen nonaktif" })).toBeVisible();
    await expectNoA11yViolations(owner);
    await expectResponsive(owner);

    await owner.getByRole("button", { name: "Daftarkan agen" }).first().click();
    const dialog = owner.getByRole("dialog", { name: "Daftarkan agen" });
    await dialog.getByRole("button", { name: "Simpan agen" }).click();
    await expect(dialog.getByText("Isi nama agen, minimal 2 huruf.")).toBeVisible();
    await expect(dialog.getByText("Isi nomor HP.")).toBeVisible();

    const email = uniqueEmail("agen-undang");
    const name = `Rina Mitra ${String(randomInt(100, 999))}`;
    await dialog.getByRole("combobox", { name: "Jenis" }).click();
    await owner.getByRole("option", { name: "Kantor agen" }).click();
    await dialog.getByLabel("Nama PIC").fill(name);
    await dialog.getByRole("button", { name: "Simpan agen" }).click();
    await expect(dialog.getByText("Isi nama kantor agen.")).toBeVisible();
    await dialog.getByLabel("Nama kantor agen").fill("Properti Maju Bekasi");
    await dialog.getByLabel("Nomor HP").fill("0813 5555 0101");
    await dialog.getByLabel("Email").fill(email);
    await dialog.getByLabel("Mulai berlaku").fill("2026-12-01");
    await dialog.getByLabel("Berakhir").fill("2027-11-30");
    await dialog.getByLabel("NPWP (opsional)").fill("01.234.567.8-901.000");
    await dialog.getByLabel("Bank (opsional)").fill("BSN");
    await dialog.getByLabel("Nomor rekening (opsional)").fill("7001234567");
    await dialog.getByLabel("Atas nama (opsional)").fill(name);
    await dialog.getByRole("button", { name: "Simpan agen" }).click();
    await expect(owner.getByText("Agen terdaftar.")).toBeVisible();

    const { data: agent } = await adminClient()
      .from("agents")
      .select("id, code, kind, office_name, phone, agent_finance(npwp, account_number)")
      .eq("email", email)
      .single();
    expect(agent).toMatchObject({
      kind: "kantor",
      office_name: "Properti Maju Bekasi",
      phone: "+6281355550101",
      agent_finance: { npwp: "012345678901000", account_number: "7001234567" },
    });
    expect(agent?.code).toMatch(/^AGN-\d{4}$/);

    const card = owner.getByRole("listitem", { name: `Agen ${name}` });
    await expect(card.getByText("Belum diundang")).toBeVisible();
    await card.getByLabel(`File perjanjian ${name}`).setInputFiles({
      name: "perjanjian.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(owner.getByText("Perjanjian tersimpan.")).toBeVisible();
    await expect(card.getByRole("link", { name: `Lihat perjanjian ${name}` })).toBeVisible();
    const { data: withFile } = await adminClient()
      .from("agents")
      .select("agreement_path")
      .eq("email", email)
      .single();
    expect(withFile?.agreement_path).toMatch(
      new RegExp(`^${agent?.id ?? ""}/perjanjian-.+\\.pdf$`),
    );

    await card.getByRole("button", { name: `Undang ${name}` }).click();
    await expect(
      owner.getByRole("status").filter({ hasText: `Undangan terkirim ke ${email}` }),
    ).toBeVisible();
    await expect(card.getByText("Menunggu aktivasi")).toBeVisible();
    const { data: linked } = await adminClient()
      .from("agents")
      .select("user_id")
      .eq("email", email)
      .single();
    const { data: roles } = await adminClient()
      .from("user_roles")
      .select("role")
      .eq("user_id", linked?.user_id ?? "");
    expect(roles).toEqual([{ role: "agen" }]);

    await owner.getByRole("button", { name: "Aktifkan portal agen" }).click();
    await owner
      .getByRole("dialog", { name: "Aktifkan portal agen?" })
      .getByRole("button", { name: "Ya, aktifkan" })
      .click();
    await expect(owner.getByText("Portal agen aktif.")).toBeVisible();
    const { data: settings } = await adminClient()
      .from("agent_settings")
      .select("enabled")
      .eq("id", true)
      .single();
    expect(settings?.enabled).toBe(true);

    const mail = await waitForEmail(email, INVITE_SUBJECT);
    expect(mail.html).toContain("Portal Agen KIS Group");
    expect(mail.text).toContain("Agen properti");
    const link = linkFrom(mail, "/agen/auth/confirm");
    const inviteeContext = await browser.newContext({ storageState: undefined });
    const invitee = await inviteeContext.newPage();
    await invitee.goto(link);
    await expect(invitee).toHaveURL("/agen/aktivasi");
    await expect(
      invitee.getByRole("heading", { level: 1, name: "Aktifkan akun agen" }),
    ).toBeVisible();
    await expectNoA11yViolations(invitee);
    const form = invitee.getByRole("form", { name: "Aktivasi akun agen" });
    await form.getByLabel("Password baru", { exact: true }).fill(E2E_PASSWORD);
    await form.getByLabel("Ulangi password", { exact: true }).fill("Beda2026Sekali");
    await form.getByRole("button", { name: "Aktifkan akun" }).click();
    await expect(form.getByText("Konfirmasi password tidak sama.")).toBeVisible();
    await form.getByLabel("Ulangi password", { exact: true }).fill(E2E_PASSWORD);
    await form.getByRole("button", { name: "Aktifkan akun" }).click();
    await expect(invitee).toHaveURL("/agen");
    await expect(
      invitee.getByRole("heading", { level: 1, name: "Properti Maju Bekasi" }),
    ).toBeVisible();
    await expect(invitee.getByText("BSN ****4567")).toBeVisible();
    await expectNoA11yViolations(invitee);
    await expectResponsive(invitee);
    const { data: profile } = await adminClient()
      .from("profiles")
      .select("activated_at, needs_password, phone")
      .eq("id", linked?.user_id ?? "")
      .single();
    expect(profile).toMatchObject({ needs_password: false, phone: "+6281355550101" });
    expect(profile?.activated_at).not.toBeNull();

    await ownerContext.close();
    await inviteeContext.close();
  });

  test("akun agen terpisah dari portal karyawan", async ({ browser, page }) => {
    await setPortal(true);
    const { user } = await createAgent();
    const agentPage = await agentLogin(browser, user);
    await expect(agentPage).toHaveURL("/agen");
    await agentPage.goto("/portal/beranda");
    await expect(agentPage).toHaveURL(/\/portal\/akses-ditolak/);
    await agentPage.context().close();

    await page.goto("/portal/login");
    await loginViaForm(page, user);
    await expect(
      page.getByText("Akun ini khusus portal agen. Masuk lewat halaman agen."),
    ).toBeVisible();

    const marketingContext = await browser.newContext({
      storageState: storageStateFor("marketing"),
    });
    const marketing = await marketingContext.newPage();
    await marketing.goto("/agen");
    await expect(marketing).toHaveURL("/agen/ditolak");
    await expect(
      marketing.getByRole("heading", { name: "Akun ini tidak bisa membuka portal agen" }),
    ).toBeVisible();
    await marketing.goto("/agen/login");
    await loginViaForm(marketing, {
      email: (await createPortalUser({ role: "marketing", prefix: "bukan-agen" })).email,
      password: E2E_PASSWORD,
    });
    await expect(
      marketing.getByText("Akun ini bukan akun agen. Karyawan masuk lewat portal."),
    ).toBeVisible();
    await marketing.goto("/portal/owner/agen");
    await expect(marketing.getByRole("heading", { level: 1, name: "Agen dan broker" })).toHaveCount(
      0,
    );
    await marketingContext.close();
  });

  test("owner menonaktifkan agen, sesi agen tertutup dan tidak bisa masuk lagi", async ({
    browser,
  }) => {
    await setPortal(true);
    const { user, agentId } = await createAgent();
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/owner/agen");
    const card = owner.getByRole("listitem", { name: `Agen ${user.fullName}` });
    await card.getByRole("button", { name: `Nonaktifkan ${user.fullName}` }).click();
    await owner
      .getByRole("dialog", { name: `Nonaktifkan ${user.fullName}?` })
      .getByRole("button", { name: "Ya, nonaktifkan" })
      .click();
    await expect(owner.getByText(`${user.fullName} dinonaktifkan.`)).toBeVisible();
    await expect(card.getByText("Nonaktif", { exact: true })).toBeVisible();
    const { data: agent } = await adminClient()
      .from("agents")
      .select("is_active")
      .eq("id", agentId)
      .single();
    const { data: profile } = await adminClient()
      .from("profiles")
      .select("is_active")
      .eq("id", user.id)
      .single();
    expect(agent?.is_active).toBe(false);
    expect(profile?.is_active).toBe(false);

    const agentPage = await agentLogin(browser, user);
    await expect(agentPage.getByRole("alert")).toContainText(/tidak aktif|salah/);
    await expect(agentPage).toHaveURL(/\/agen\/login/);
    await agentPage.context().close();
    await ownerContext.close();
  });

  test("agen tanpa password diarahkan ke aktivasi", async ({ browser }) => {
    await setPortal(true);
    const { user } = await createAgent({ complete: false });
    await adminClient().from("profiles").update({ needs_password: true }).eq("id", user.id);
    const page = await agentLogin(browser, user);
    await expect(page).toHaveURL("/agen/aktivasi");
    await page.goto("/agen/akun");
    await expect(page).toHaveURL("/agen/aktivasi");
    await page.context().close();
  });
});
