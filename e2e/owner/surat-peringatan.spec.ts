import { randomInt } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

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

async function choose(page: Page, scope: Locator, label: string, option: string | RegExp) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function nameOf(userId: string): Promise<string> {
  const { data } = await adminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  return data?.full_name ?? "";
}

async function setManager(userId: string, managerId: string) {
  const { error } = await adminClient()
    .from("employee_profiles")
    .upsert({ user_id: userId, manager_id: managerId }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}

async function letterOf(userId: string) {
  const { data, error } = await adminClient()
    .from("warning_letters")
    .select(
      "id, number, level, suggested_level, status, issued_on, valid_until, decided_by, created_by, acknowledged_at, employee_response, employee_stamp_id, refused_at, revoked_at, revoke_note",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function notificationHref(userId: string, kind: "sp_terbit" | "sp_diterima") {
  const { data } = await adminClient()
    .from("notifications")
    .select("href")
    .eq("user_id", userId)
    .eq("kind", kind)
    .limit(1)
    .maybeSingle();
  return data?.href ?? null;
}

test.describe("Surat peringatan", () => {
  test("atasan mengajukan SP dengan bukti, owner menyetujui, karyawan menandatangani tanda terima", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const manager = await createPortalUser({ role: "marketing_manager", prefix: "atasan-sp" });
    const employee = await createPortalUser({ role: "marketing", prefix: "karyawan-sp" });
    await setManager(employee.id, manager.id);
    const name = await nameOf(employee.id);

    const employeePage = await login(browser, employee, true);
    await employeePage.goto("/portal/akun");
    await expect(employeePage.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(employeePage.getByRole("list", { name: "Surat peringatan saya" })).toHaveCount(0);

    const managerPage = await login(browser, manager);
    await managerPage.goto("/portal/surat-peringatan");
    await expect(
      managerPage.getByRole("heading", { level: 1, name: "Surat peringatan" }),
    ).toBeVisible();
    await expectNoA11yViolations(managerPage);
    await expectResponsive(managerPage);

    await managerPage.getByRole("button", { name: "Buat SP" }).click();
    const form = managerPage.getByRole("dialog", { name: "Surat peringatan", exact: true });
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await choose(managerPage, form, "Karyawan", new RegExp(`^${escape(name)}`));
    await expect(
      form.getByText("Belum ada surat peringatan aktif. Tingkat awal SP1."),
    ).toBeVisible();
    await form.getByLabel("Tanggal kejadian").fill(wibDate(-2));
    await form.getByLabel("Pelanggaran", { exact: true }).fill("abc");
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Tulis pelanggaran minimal 5 karakter.")).toBeVisible();
    await expect(form.getByText("Tulis kronologi minimal 10 karakter.")).toBeVisible();
    await form.getByLabel("Pelanggaran", { exact: true }).fill("Tidak masuk kerja tanpa kabar");
    await form
      .getByLabel("Kronologi")
      .fill("Tidak hadir dua hari berturut-turut tanpa izin dan tidak bisa dihubungi.");
    await form
      .getByLabel("File bukti")
      .setInputFiles({ name: "rekap-absen.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(form.getByText("rekap-absen.pdf")).toBeVisible();
    await expectNoA11yViolations(managerPage);
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(managerPage.getByText("Draf surat peringatan dibuat.")).toBeVisible();

    const draft = await letterOf(employee.id);
    expect(draft).toMatchObject({
      level: "sp1",
      suggested_level: "sp1",
      status: "draf",
      created_by: manager.id,
    });
    const number = draft?.number ?? "";
    expect(number).toMatch(/^SP-\d{4}-\d{4,}$/);
    const { data: evidence } = await adminClient()
      .from("warning_letter_evidence")
      .select("path, mime_type")
      .eq("letter_id", draft?.id ?? "");
    expect(evidence).toHaveLength(1);
    expect(evidence?.[0]?.mime_type).toBe("application/pdf");
    expect(evidence?.[0]?.path.startsWith(`${employee.id}/`)).toBe(true);

    await managerPage
      .getByRole("listitem", { name: `Surat peringatan ${number} ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = managerPage.getByRole("dialog", { name: `Surat peringatan ${number}` });
    await expect(detail.getByRole("list", { name: `Bukti ${number}` })).toBeVisible();
    await detail.getByRole("button", { name: "Ajukan" }).click();
    await managerPage
      .getByRole("dialog", { name: `Ajukan ${number}?` })
      .getByRole("button", { name: "Ajukan" })
      .click();
    await expect(managerPage.getByText("Surat peringatan diajukan untuk disetujui.")).toBeVisible();
    expect((await letterOf(employee.id))?.status).toBe("menunggu");

    const owner = await createPortalUser({ role: "owner", prefix: "owner-sp" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Surat peringatan ${number}` });
    await expect(
      card.getByText("Pelanggaran: Tidak masuk kerja tanpa kabar").first(),
    ).toBeVisible();
    const proof = card.getByRole("link", { name: /PDF bukti 1/ });
    const href = (await proof.getAttribute("href")) ?? "";
    const opened = await ownerPage.request.get(href, { maxRedirects: 0 });
    expect([302, 303, 307]).toContain(opened.status());
    expect(opened.headers().location).toContain("warning-evidence");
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

    const issued = await letterOf(employee.id);
    expect(issued).toMatchObject({ status: "terbit", decided_by: owner.id, issued_on: wibDate(0) });
    expect((issued?.valid_until ?? "") > wibDate(170)).toBe(true);
    expect((issued?.valid_until ?? "") < wibDate(185)).toBe(true);
    await expect.poll(() => notificationHref(employee.id, "sp_terbit")).toBe("/portal/akun#sp");

    await employeePage.reload();
    const mine = employeePage.getByRole("listitem", { name: `Surat peringatan ${number}` });
    await expect(mine.getByText("Perlu tanda tangan")).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await mine.getByRole("button").first().click();
    const letter = employeePage.getByRole("dialog", { name: `Surat peringatan ${number}` });
    const download = employeePage.waitForEvent("download");
    await letter.getByRole("button", { name: "Unduh SP" }).click();
    expect((await download).suggestedFilename()).toBe(
      `surat-peringatan-${number.toLowerCase()}.pdf`,
    );
    await letter.getByRole("button", { name: "Tanda tangani tanda terima" }).click();
    const sign = employeePage.getByRole("dialog", { name: `Tanda terima ${number}` });
    await sign.getByLabel("Tanggapan (opsional)").fill("Saya sedang sakit dan lupa mengabari.");
    await sign.getByRole("button", { name: "Tanda tangani" }).click();
    await employeePage
      .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(employeePage.getByText("Tanda terima disimpan.")).toBeVisible();
    const signed = await letterOf(employee.id);
    expect(signed?.acknowledged_at).not.toBeNull();
    expect(signed?.employee_stamp_id).not.toBeNull();
    expect(signed?.employee_response).toBe("Saya sedang sakit dan lupa mengabari.");
    await expect.poll(() => notificationHref(manager.id, "sp_diterima")).not.toBeNull();
    await employeePage.context().close();

    await managerPage.reload();
    await managerPage.getByRole("button", { name: /^Aktif/ }).click();
    await expect(
      managerPage.getByRole("listitem", { name: `Surat peringatan ${number} ${name}` }),
    ).toBeVisible();
    await managerPage.context().close();
  });

  test("HR menaikkan tingkat otomatis, mencatat penolakan tanda tangan, lalu mencabut SP", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hr = await createPortalUser({ role: "hr_manager", prefix: "hr-sp" });
    const employee = await createPortalUser({ role: "site_supervisor", prefix: "naik-sp" });
    const name = await nameOf(employee.id);
    const seed = `SP-1999-${String(randomInt(100_000, 999_999))}`;
    const { error } = await adminClient()
      .from("warning_letters")
      .insert({
        number: seed,
        user_id: employee.id,
        level: "sp1",
        suggested_level: "sp1",
        violation: "Terlambat berulang",
        chronology: "Terlambat lebih dari 30 menit pada lima hari kerja.",
        incident_on: wibDate(-30),
        valid_months: 6,
        issued_on: wibDate(-20),
        valid_until: wibDate(150),
        status: "terbit",
        created_by: hr.id,
      });
    if (error) throw new Error(error.message);

    const page = await login(browser, hr);
    await page.goto("/portal/surat-peringatan");
    await page.getByRole("button", { name: "Buat SP" }).click();
    const form = page.getByRole("dialog", { name: "Surat peringatan", exact: true });
    await choose(page, form, "Karyawan", new RegExp(`^${escape(name)}`));
    await expect(
      form.getByText(/^SP1 aktif sampai .+\. Tingkat paling rendah sekarang SP2\.$/),
    ).toBeVisible();
    await form.getByRole("combobox", { name: "Tingkat", exact: true }).click();
    await expect(page.getByRole("option", { name: "SP1", exact: true })).toHaveCount(0);
    await page.getByRole("option", { name: "SP3", exact: true }).click();
    await form.getByLabel("Tanggal kejadian").fill(wibDate(-1));
    await form.getByLabel("Pelanggaran", { exact: true }).fill("Membawa material proyek keluar");
    await form
      .getByLabel("Kronologi")
      .fill("Membawa semen proyek keluar lokasi tanpa surat jalan, disaksikan satpam.");
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(page.getByText("Draf surat peringatan dibuat.")).toBeVisible();
    expect(await letterOf(employee.id)).toMatchObject({
      level: "sp3",
      suggested_level: "sp2",
      status: "draf",
    });

    await page.getByRole("button", { name: /^Aktif/ }).click();
    await page
      .getByRole("listitem", { name: `Surat peringatan ${seed} ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = page.getByRole("dialog", { name: `Surat peringatan ${seed}` });
    await detail.getByRole("button", { name: "Menolak tanda tangan" }).click();
    const refuse = page.getByRole("dialog", { name: "Catat penolakan tanda tangan" });
    await refuse
      .getByLabel("Kejadian dan saksi")
      .fill("Menolak tanda tangan, disaksikan manajer proyek.");
    await refuse.getByRole("button", { name: "Catat" }).click();
    await expect(page.getByText("Penolakan tanda tangan dicatat.")).toBeVisible();
    await expect(detail.getByRole("button", { name: "Menolak tanda tangan" })).toHaveCount(0);

    await detail.getByRole("button", { name: "Cabut" }).click();
    const revoke = page.getByRole("dialog", { name: `Cabut ${seed}?` });
    await revoke.getByRole("button", { name: "Ya, cabut" }).click();
    await expect(revoke.getByText("Tulis alasan pencabutan minimal 5 karakter.")).toBeVisible();
    await revoke
      .getByLabel("Alasan pencabutan")
      .fill("Keterlambatan karena banjir yang terverifikasi.");
    await revoke.getByRole("button", { name: "Ya, cabut" }).click();
    await expect(page.getByText("Surat peringatan dicabut.")).toBeVisible();

    const { data: revoked } = await adminClient()
      .from("warning_letters")
      .select("status, refused_at, revoked_at, revoke_note")
      .eq("number", seed)
      .single();
    expect(revoked?.status).toBe("dicabut");
    expect(revoked?.refused_at).not.toBeNull();
    expect(revoked?.revoke_note).toBe("Keterlambatan karena banjir yang terverifikasi.");
    await page.getByRole("button", { name: /^Riwayat/ }).click();
    await expect(
      page.getByRole("listitem", { name: `Surat peringatan ${seed} ${name}` }),
    ).toBeVisible();
    await page.context().close();
  });
});

test.describe("Surat peringatan (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka daftar surat peringatan", async ({ page, consoleErrors }) => {
    await page.goto("/portal/surat-peringatan");
    await expectNotFound(page, consoleErrors);
  });
});
