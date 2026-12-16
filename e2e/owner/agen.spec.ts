import { randomInt } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { createPortalUser, E2E_PASSWORD, uniqueEmail, type TestUser } from "../factories/users";
import { linkFrom, waitForEmail } from "../fixtures/mailpit";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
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

async function agentLogin(browser: Browser, user: TestUser, signedIn = true): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/agen/login");
  await loginViaForm(page, user);
  if (signedIn) await expect(page).not.toHaveURL(/\/agen\/login/);
  return page;
}

test.describe("Portal agen", () => {
  test("portal nonaktif: alamat agen 404 dan agen tidak bisa masuk", async ({
    page,
    consoleErrors,
  }) => {
    await setPortal(false);
    await page.goto("/agen/login");
    await expectNotFound(page, consoleErrors);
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

    await card.getByRole("button", { name: `Undang akun ${name}` }).click();
    await expect(owner.getByText(`Undangan terkirim ke ${email}.`)).toBeVisible();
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

    const agentPage = await agentLogin(browser, user, false);
    await expect(
      agentPage.getByRole("alert").filter({ hasText: /tidak aktif|salah/ }),
    ).toBeVisible();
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

async function claimFor(phone: string) {
  const { data } = await adminClient()
    .from("leads")
    .select("id, source_kind, source_detail, agent_id, agent_claims(status, expires_at)")
    .eq("phone", phone)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
}

async function seedClaim(agentId: string, name: string, days: number) {
  const phone = `+62813${String(randomInt(10_000_000, 99_999_999))}`;
  const { data: lead, error } = await adminClient()
    .from("leads")
    .insert({ full_name: name, phone, source_kind: "agen", agent_id: agentId })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat lead: ${error.message}`);
  const { data: claim } = await adminClient()
    .from("agent_claims")
    .insert({
      agent_id: agentId,
      lead_id: lead.id,
      expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
    })
    .select("id, expires_at")
    .single();
  if (!claim) throw new Error("Gagal membuat klaim.");
  return { leadId: lead.id, claimId: claim.id, expiresAt: claim.expires_at };
}

test.describe("Klaim konsumen agen", () => {
  test("agen mendaftarkan konsumen ke CRM, nomor yang sudah ada ditolak", async ({ browser }) => {
    await setPortal(true);
    const { user, agentId } = await createAgent();
    const page = await agentLogin(browser, user);
    await page.goto("/agen/konsumen");
    await expect(page.getByRole("heading", { level: 1, name: "Konsumen saya" })).toBeVisible();
    await expect(page.getByText("Belum ada konsumen")).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Daftarkan konsumen" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Daftarkan konsumen" });
    await dialog.getByRole("button", { name: "Daftarkan" }).click();
    await expect(dialog.getByText("Isi nama konsumen, minimal 2 huruf.")).toBeVisible();
    await expect(dialog.getByText("Centang persetujuan konsumen dulu.")).toBeVisible();

    const local = phone();
    const e164 = `+62${local.slice(1)}`;
    await dialog.getByLabel("Nama konsumen").fill("Budi Calon Pembeli");
    await dialog.getByLabel("Nomor HP konsumen").fill(local);
    await dialog
      .getByLabel("Catatan untuk marketing (opsional)")
      .fill("Minat tipe 36, rencana KPR.");
    await dialog.getByLabel(/Konsumen sudah setuju/).check();
    await dialog.getByRole("button", { name: "Daftarkan" }).click();
    await expect(page.getByText("Konsumen terdaftar. Terlindungi 30 hari.")).toBeVisible();
    const card = page.getByRole("listitem", { name: "Konsumen Budi Calon Pembeli" });
    await expect(card.getByText("Terlindungi")).toBeVisible();

    const lead = await claimFor(e164);
    expect(lead).toMatchObject({ source_kind: "agen", agent_id: agentId });
    expect(lead?.agent_claims).toHaveLength(1);
    expect(lead?.agent_claims[0]?.status).toBe("aktif");
    const days = (Date.parse(lead?.agent_claims[0]?.expires_at ?? "") - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThanOrEqual(30);

    const taken = `0813${String(randomInt(10_000_000, 99_999_999))}`;
    await adminClient()
      .from("leads")
      .insert({ full_name: "Lead Website", phone: `+62${taken.slice(1)}`, source_kind: "website" });
    await page.getByRole("button", { name: "Daftarkan konsumen" }).first().click();
    const again = page.getByRole("dialog", { name: "Daftarkan konsumen" });
    await again.getByLabel("Nama konsumen").fill("Sudah Ada");
    await again.getByLabel("Nomor HP konsumen").fill(taken);
    await again.getByLabel(/Konsumen sudah setuju/).check();
    await again.getByRole("button", { name: "Daftarkan" }).click();
    await expect(
      again.getByText("Nomor ini sudah terdaftar di KIS Group, jadi tidak bisa diklaim."),
    ).toBeVisible();
    await again.getByRole("button", { name: "Batal" }).click();

    for (const path of ["/agen/unit", "/agen/materi", "/agen/notifikasi"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoA11yViolations(page);
    }
    await page.context().close();
  });

  test("agen melihat siteplan proyek dengan status dan harga kavling", async ({ browser }) => {
    await setPortal(true);
    const admin = adminClient();
    const slug = `uji-siteplan-agen-${String(randomInt(100_000, 999_999))}`;
    const name = `Perumahan Agen ${slug.slice(-6)}`;
    const { data: project, error } = await admin
      .from("projects")
      .insert({ slug, name, status: "tersedia", content_status: "terbit", sort_order: 950 })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const path = `siteplan/${project.id}/agen.png`;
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
    const block = `G${String(randomInt(100, 999))}`;
    const { error: unitError } = await admin.from("units").insert([
      {
        project_id: project.id,
        block,
        number: "1",
        code: `${block}-1`,
        price: 575_000_000,
        land_area: 72,
        building_area: 36,
        status: "tersedia",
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
        code: `${block}-2`,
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

    const { user } = await createAgent();
    const page = await agentLogin(browser, user);
    await page.goto(`/agen/unit?proyek=${project.id}`);
    await expect(page.getByRole("heading", { level: 2, name: `Siteplan ${name}` })).toBeVisible();
    await expect(page.getByRole("img", { name: `Siteplan ${name}` })).toBeVisible();
    await expect(page.getByRole("listitem", { name: `Unit ${block}-1` })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: `Unit ${block}-1, Tersedia` }).click();
    const open = page.getByRole("dialog", { name: `Unit ${block}-1` });
    await expect(open.getByText("Rp 575.000.000")).toBeVisible();
    await expect(open.getByText("72 / 36 m2")).toBeVisible();
    await expect(open.getByRole("link", { name: "Tanya unit ini" })).toHaveCount(0);
    await open.getByRole("button", { name: "Tutup" }).click();
    await expect(open).toBeHidden();

    await page.getByRole("button", { name: `Unit ${block}-2, Terjual` }).click();
    const sold = page.getByRole("dialog", { name: `Unit ${block}-2` });
    await expect(sold.getByText("Rp 590.000.000")).toHaveCount(0);
    await sold.getByRole("button", { name: "Tutup" }).click();

    await admin
      .from("units")
      .update({ deleted_at: new Date().toISOString() })
      .eq("project_id", project.id);
    await admin
      .from("projects")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", project.id);
    await page.context().close();
  });

  test("manajer memperpanjang dan membatalkan klaim, booking mengunci klaim", async ({
    browser,
  }) => {
    await setPortal(true);
    const { user, agentId } = await createAgent();
    const tag = String(randomInt(100, 999));
    const kept = await seedClaim(agentId, `Klaim Perpanjang ${tag}`, 2);
    await seedClaim(agentId, `Klaim Batal ${tag}`, 10);
    const booked = await seedClaim(agentId, `Klaim Booking ${tag}`, 10);

    const managerContext = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await managerContext.newPage();
    await manager.goto("/portal/crm");
    await manager.getByRole("link", { name: "Klaim agen" }).click();
    await expect(manager).toHaveURL("/portal/crm/klaim-agen");
    await expectNoA11yViolations(manager);
    await expectResponsive(manager);

    const keptCard = manager.getByRole("listitem", { name: `Klaim Klaim Perpanjang ${tag}` });
    await keptCard.getByRole("button", { name: /^Lihat detail/ }).click();
    await manager
      .getByRole("dialog", { name: `Klaim Klaim Perpanjang ${tag}` })
      .getByRole("button", { name: `Perpanjang klaim Klaim Perpanjang ${tag}` })
      .click();
    const extend = manager.getByRole("dialog", {
      name: `Perpanjang klaim Klaim Perpanjang ${tag}`,
    });
    await extend.getByLabel("Tambah masa klaim (hari)").fill("100");
    await extend.getByRole("button", { name: "Perpanjang klaim" }).click();
    await expect(extend.getByText("Perpanjangan maksimal 90 hari.")).toBeVisible();
    await extend.getByLabel("Tambah masa klaim (hari)").fill("14");
    await extend.getByRole("button", { name: "Perpanjang klaim" }).click();
    await expect(manager.getByText("Klaim diperpanjang.")).toBeVisible();
    const { data: extended } = await adminClient()
      .from("agent_claims")
      .select("expires_at")
      .eq("id", kept.claimId)
      .single();
    expect(Date.parse(extended?.expires_at ?? "") - Date.parse(kept.expiresAt)).toBeGreaterThan(
      13 * 86_400_000,
    );

    await manager
      .getByRole("dialog", { name: `Klaim Klaim Perpanjang ${tag}` })
      .getByRole("button", { name: "Tutup" })
      .click();
    const cancelCard = manager.getByRole("listitem", { name: `Klaim Klaim Batal ${tag}` });
    await cancelCard.getByRole("button", { name: /^Lihat detail/ }).click();
    const cancelBox = manager.getByRole("dialog", { name: `Klaim Klaim Batal ${tag}` });
    await cancelBox.getByRole("button", { name: `Batalkan klaim Klaim Batal ${tag}` }).click();
    const cancel = manager.getByRole("dialog", { name: `Batalkan klaim Klaim Batal ${tag}?` });
    await cancel.getByRole("button", { name: "Batalkan klaim" }).click();
    await expect(cancel.getByText("Tulis alasan pembatalan, minimal 5 huruf.")).toBeVisible();
    await cancel.getByLabel("Alasan").fill("Konsumen sudah ditangani marketing internal.");
    await cancel.getByRole("button", { name: "Batalkan klaim" }).click();
    await expect(manager.getByText("Klaim dibatalkan.")).toBeVisible();
    await expect(cancelBox.getByText("Dibatalkan", { exact: true }).first()).toBeVisible();

    await adminClient().from("leads").update({ stage: "booking_fee" }).eq("id", booked.leadId);
    const { data: locked } = await adminClient()
      .from("agent_claims")
      .select("status")
      .eq("id", booked.claimId)
      .single();
    expect(locked?.status).toBe("closing");
    const { data: notes } = await adminClient()
      .from("notifications")
      .select("kind, href")
      .eq("user_id", user.id);
    expect(notes).toContainEqual({ kind: "konsumen_agen_closing", href: "/agen/konsumen" });

    const agentPage = await agentLogin(browser, user);
    await agentPage.goto("/agen/konsumen");
    await expect(
      agentPage
        .getByRole("listitem", { name: `Konsumen Klaim Booking ${tag}` })
        .getByText("Closing", { exact: true })
        .first(),
    ).toBeVisible();
    await agentPage.getByRole("link", { name: /Notifikasi, 1 belum dibaca/ }).click();
    await expect(agentPage.getByText(`Klaim Booking ${tag} sudah booking`)).toBeVisible();
    await agentPage.context().close();
    await managerContext.close();
  });
});

async function seedProject(label: string) {
  const slug = `uji-komisi-${String(randomInt(10_000, 99_999))}`;
  const { data, error } = await adminClient()
    .from("projects")
    .insert({ slug, name: `${label} ${slug.slice(-5)}`, status: "tersedia" })
    .select("id, name")
    .single();
  if (error) throw new Error(`Gagal membuat proyek: ${error.message}`);
  return data;
}

test.describe("Komisi agen", () => {
  test("owner mengatur skema komisi dan tarif PPh", async ({ browser }) => {
    await setPortal(true);
    const project = await seedProject("Proyek Skema");
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/owner/agen");
    await owner.getByRole("button", { name: "Tambah skema" }).click();
    const dialog = owner.getByRole("dialog", { name: "Tambah skema komisi" });
    await dialog.getByRole("combobox", { name: "Proyek" }).click();
    await owner.getByRole("option", { name: project.name }).click();
    await dialog.getByRole("button", { name: "Simpan skema" }).click();
    await expect(dialog.getByText("Isi persen komisi, 0,01 sampai 20.")).toBeVisible();
    await dialog.getByLabel("Komisi (%)").fill("2.5");
    await dialog.getByLabel("Termin booking (%)").fill("40");
    await dialog.getByRole("button", { name: "Simpan skema" }).click();
    await expect(owner.getByText("Skema komisi ditambahkan.")).toBeVisible();
    const { data: scheme } = await adminClient()
      .from("agent_commission_schemes")
      .select("basis, rate, booking_share, is_active")
      .eq("project_id", project.id)
      .single();
    expect(scheme).toEqual({ basis: "persen", rate: 2.5, booking_share: 40, is_active: true });
    await expectNoA11yViolations(owner);

    await owner.getByRole("button", { name: "Tarif PPh" }).click();
    const pph = owner.getByRole("dialog", { name: "Tarif PPh komisi" });
    await pph.getByLabel("Perorangan tanpa NPWP (%)").fill("60");
    await pph.getByRole("button", { name: "Simpan tarif" }).click();
    await expect(pph.getByText("Tarif maksimal 50%.")).toBeVisible();
    await pph.getByLabel("Perorangan tanpa NPWP (%)").fill("3");
    await pph.getByRole("button", { name: "Simpan tarif" }).click();
    await expect(owner.getByText("Tarif PPh tersimpan.")).toBeVisible();
    await ownerContext.close();
  });

  test("keuangan menghitung, owner menyetujui, keuangan mentransfer, agen melihat buktinya", async ({
    browser,
  }) => {
    await setPortal(true);
    const project = await seedProject("Proyek Komisi");
    await adminClient()
      .from("agent_commission_schemes")
      .insert({ project_id: project.id, basis: "persen", rate: 2, booking_share: 50 });
    const { user, agentId } = await createAgent();
    await adminClient()
      .from("agent_finance")
      .upsert({ agent_id: agentId, npwp: "012345678901000" });
    const name = `Konsumen Komisi ${String(randomInt(100, 999))}`;
    const { data: lead } = await adminClient()
      .from("leads")
      .insert({
        full_name: name,
        phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
        source_kind: "agen",
        agent_id: agentId,
        project_id: project.id,
      })
      .select("id")
      .single();
    await adminClient()
      .from("agent_claims")
      .insert({
        agent_id: agentId,
        lead_id: lead?.id ?? "",
        expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      });
    await adminClient()
      .from("leads")
      .update({ stage: "booking_fee" })
      .eq("id", lead?.id ?? "");

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/komisi-agen");
    await expect(finance.getByRole("heading", { level: 1, name: "Komisi agen" })).toBeVisible();
    await expectNoA11yViolations(finance);
    await expectResponsive(finance);
    const card = finance.getByRole("button", { name: `Lihat detail ${name}` });
    await expect(card).toContainText("Perlu harga jual");
    await expect(finance.getByRole("listitem", { name: `Termin booking ${name}` })).toHaveCount(0);
    await card.click();
    const detail = finance.getByRole("dialog", { name: `Komisi ${name}` });
    await detail.getByRole("button", { name: `Tetapkan harga jual ${name}` }).click();
    const price = finance.getByRole("dialog", { name: `Harga jual ${name}` });
    await price.getByLabel("Harga jual (Rp)").fill("500000000");
    await price.getByLabel("Kode unit (opsional)").fill("B-12");
    await price.getByRole("button", { name: "Hitung komisi" }).click();
    await expect(finance.getByText("Komisi dihitung.")).toBeVisible();
    const booking = detail.getByRole("listitem", { name: `Termin booking ${name}` });
    await expect(booking.getByText("Perlu persetujuan")).toBeVisible();
    await expect(booking.getByText("Rp 4.875.000")).toBeVisible();
    await expectNoA11yViolations(finance);

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/komisi-agen");
    await owner.getByRole("button", { name: `Lihat detail ${name}` }).click();
    await owner
      .getByRole("dialog", { name: `Komisi ${name}` })
      .getByRole("listitem", { name: `Termin booking ${name}` })
      .getByRole("button", { name: `Setujui termin booking ${name}` })
      .click();
    await owner
      .getByRole("dialog", { name: `Setujui termin booking ${name}?` })
      .getByRole("button", { name: "Ya, setujui" })
      .click();
    await expect(owner.getByText("Termin disetujui.")).toBeVisible();
    await ownerContext.close();

    await finance.reload();
    await finance.getByRole("button", { name: `Lihat detail ${name}` }).click();
    await booking.getByRole("button", { name: `Catat transfer termin booking ${name}` }).click();
    const pay = finance.getByRole("dialog", { name: `Catat transfer termin booking ${name}` });
    await pay.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(pay.getByText("Unggah bukti transfer dulu.")).toBeVisible();
    await pay.getByLabel("Nomor referensi (opsional)").fill("TRF-0001");
    await pay.getByLabel("File bukti transfer").setInputFiles({
      name: "bukti.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await pay.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(finance.getByText("Pembayaran komisi tercatat.")).toBeVisible();
    await expect(booking.getByText("Sudah ditransfer")).toBeVisible();
    const { data: paid } = await adminClient()
      .from("agent_commission_payouts")
      .select("status, transfer_ref, proof_path, net")
      .eq("stage", "booking")
      .eq("transfer_ref", "TRF-0001")
      .single();
    expect(paid?.status).toBe("dibayar");
    expect(paid?.net).toBe(4_875_000);
    expect(paid?.proof_path).toMatch(new RegExp(`^${agentId}/komisi-.+\\.pdf$`));
    await financeContext.close();

    const agentPage = await agentLogin(browser, user);
    await agentPage.goto("/agen/komisi");
    await expect(agentPage.getByRole("heading", { level: 1, name: "Komisi saya" })).toBeVisible();
    const mine = agentPage.getByRole("listitem", { name: `Komisi ${name}` });
    await expect(mine.getByText("Sudah ditransfer")).toBeVisible();
    await expect(mine.getByRole("link", { name: "Lihat bukti transfer" })).toBeVisible();
    await expectNoA11yViolations(agentPage);
    await expectResponsive(agentPage);
    await agentPage.context().close();
  });
});
