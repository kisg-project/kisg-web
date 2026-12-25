import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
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

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function everyDaySchedule(userId: string) {
  const { error } = await adminClient()
    .from("work_schedules")
    .insert({
      scope: "karyawan",
      user_id: userId,
      start_time: "00:00",
      end_time: "23:59:59",
      workdays: [1, 2, 3, 4, 5, 6, 7],
      late_tolerance_min: 0,
    });
  if (error) throw new Error(error.message);
}

async function requestOf(userId: string, reason: string) {
  const { data, error } = await adminClient()
    .from("leave_requests")
    .select("id, number, status, days, type_name, attachment_path, attachment_type, cancel_note")
    .eq("user_id", userId)
    .eq("reason", reason)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function usedDays(requestId: string): Promise<number> {
  const { data, error } = await adminClient()
    .from("leave_usages")
    .select("days")
    .eq("request_id", requestId);
  if (error) throw new Error(error.message);
  return data.reduce((sum, row) => sum + row.days, 0);
}

async function notified(userId: string, kind: "cuti_diputuskan" | "cuti_diajukan") {
  const { count } = await adminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind);
  return count ?? 0;
}

async function openLeave(page: Page, title: string, number: string): Promise<Locator> {
  const detail = page.getByRole("dialog", { name: title, exact: true });
  const open = await detail
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (open) return detail;
  await page
    .getByRole("listitem", { name: `Cuti ${number}` })
    .getByRole("button")
    .first()
    .click();
  await expect(detail).toBeVisible();
  return detail;
}

test.describe("Cuti dan izin", () => {
  test("HR menambah saldo, karyawan mengajukan cuti, Direktur Utama menyetujui, HR membatalkan", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-cuti-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `pengaju-cuti-${stamp}`,
    });
    await everyDaySchedule(employee.id);
    const reason = `Pulang kampung ke Yogyakarta ${stamp}`;

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/cuti");
    await expect(hrPage.getByRole("heading", { level: 1, name: "Cuti dan izin" })).toBeVisible();
    await hrPage.getByRole("button", { name: "Saldo karyawan" }).click();
    await hrPage.getByLabel("Cari nama atau NIP").fill(employee.fullName);
    await hrPage
      .getByRole("listitem", { name: `Saldo ${employee.fullName}` })
      .getByRole("button")
      .first()
      .click();
    const balance = hrPage.getByRole("dialog", { name: `Saldo cuti ${employee.fullName}` });
    await expect(balance.getByText("Belum ada hak cuti yang berlaku.")).toBeVisible();
    await balance.getByRole("button", { name: "Ubah saldo" }).click();
    const adjust = hrPage.getByRole("dialog", { name: `Ubah saldo ${employee.fullName}` });
    await adjust.getByLabel("Jumlah hari").fill("3");
    await adjust.getByLabel("Alasan").fill("No");
    await adjust.getByRole("button", { name: "Simpan" }).click();
    await expect(adjust.getByText("Tulis alasan minimal 5 karakter.")).toBeVisible();
    await adjust.getByLabel("Alasan").fill(`Kompensasi lembur proyek ${stamp}`);
    await expectNoA11yViolations(hrPage);
    await adjust.getByRole("button", { name: "Simpan" }).click();
    await toastDone(hrPage, "Saldo cuti diubah.");
    const { data: grants } = await adminClient()
      .from("leave_grants")
      .select("kind, days, created_by")
      .eq("user_id", employee.id);
    expect(grants).toEqual([{ kind: "penyesuaian", days: 3, created_by: hr.id }]);
    await expectResponsive(hrPage);

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/cuti");
    const strip = employeePage.getByRole("group", { name: "Saldo cuti saya" });
    await expect(strip.getByText("3 hari")).toBeVisible();
    await expect(employeePage.getByText("Belum ada pengajuan cuti.")).toBeVisible();
    await expect(employeePage.getByRole("button", { name: "Ajukan untuk karyawan" })).toHaveCount(
      0,
    );
    await expectNoA11yViolations(employeePage);
    await employeePage.getByRole("button", { name: "Ajukan cuti" }).click();
    const form = employeePage.getByRole("dialog", { name: "Ajukan cuti atau izin" });
    await form.getByRole("button", { name: "Ajukan" }).click();
    await expect(form.getByText("Pilih jenis cuti atau izin.")).toBeVisible();
    await expect(form.getByText("Tulis alasan minimal 5 karakter.")).toBeVisible();
    await choose(employeePage, form, "Jenis", "Cuti tahunan");
    await form.getByLabel("Mulai").fill(wibDate(0));
    await form.getByLabel("Selesai").fill(wibDate(1));
    await expect(form.getByRole("status")).toHaveText("2 hari kerja. Sisa saldo 3 hari.");
    await form.getByLabel("Alasan").fill(reason);
    await form.getByLabel("Serah terima tugas (opsional)").fill("Laporan harian dipegang rekan");
    await expectNoA11yViolations(employeePage);
    await form.getByRole("button", { name: "Ajukan" }).click();
    await toastDone(employeePage, "Pengajuan cuti terkirim.");
    const requested = await requestOf(employee.id, reason);
    expect(requested).toMatchObject({ status: "menunggu", days: 2, type_name: "Cuti tahunan" });
    const number = requested?.number ?? "";
    expect(number).toMatch(/^CUTI-\d{4}-\d{4,}$/);
    await expect(employeePage.getByRole("listitem", { name: `Cuti ${number}` })).toBeVisible();
    await expect(strip.getByText("1 hari")).toBeVisible();
    await expectResponsive(employeePage);

    const owner = await createPortalUser({ role: "owner", prefix: `owner-cuti-${stamp}` });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Cuti ${number}` });
    await expect(card.getByText(`Alasan: ${reason}`)).toBeVisible();
    await expect(card.getByText("Memotong saldo cuti")).toBeVisible();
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

    const requestId = requested?.id ?? "";
    await expect.poll(async () => (await requestOf(employee.id, reason))?.status).toBe("disetujui");
    expect(await usedDays(requestId)).toBe(2);
    await expect.poll(() => notified(employee.id, "cuti_diputuskan")).toBeGreaterThan(0);
    const before = await notified(employee.id, "cuti_diputuskan");

    await employeePage.goto("/portal/absensi");
    await expect(
      employeePage.getByText("Anda cuti hari ini: Cuti tahunan. Tidak perlu absen."),
    ).toBeVisible();
    await expect(employeePage.getByRole("button", { name: "Tetap clock in" })).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await employeePage.goto("/portal");
    await expect(employeePage.getByText("Anda cuti hari ini")).toBeVisible();

    await hrPage.goto(`/portal/cuti?cuti=${requestId}`);
    const detail = await openLeave(hrPage, `Cuti tahunan ${number}`, number);
    await expect(detail.getByText(reason)).toBeVisible();
    await detail.getByRole("button", { name: "Batalkan" }).click();
    const cancel = hrPage.getByRole("dialog", { name: `Batalkan ${number}` });
    await cancel.getByRole("button", { name: "Batalkan cuti" }).click();
    await expect(cancel.getByText("Tulis alasan pembatalan minimal 5 karakter.")).toBeVisible();
    await cancel.getByLabel("Alasan pembatalan").fill("Proyek mendesak, dijadwalkan ulang");
    await expectNoA11yViolations(hrPage);
    await cancel.getByRole("button", { name: "Batalkan cuti" }).click();
    await toastDone(hrPage, "Pengajuan cuti dibatalkan.");
    expect(await requestOf(employee.id, reason)).toMatchObject({
      status: "dibatalkan",
      cancel_note: "Proyek mendesak, dijadwalkan ulang",
    });
    expect(await usedDays(requestId)).toBe(0);
    await expect.poll(() => notified(employee.id, "cuti_diputuskan")).toBeGreaterThan(before);
    await hrPage.context().close();

    await employeePage.goto("/portal/cuti");
    await expect(strip.getByText("3 hari")).toBeVisible();
    await employeePage.context().close();
  });

  test("izin sakit lebih dari sehari wajib surat dokter, lalu karyawan membatalkan", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const stamp = randomUUID().slice(0, 6);
    const employee = await createPortalUser({ role: "marketing", prefix: `sakit-${stamp}` });
    await everyDaySchedule(employee.id);
    const reason = `Demam tinggi dan flu ${stamp}`;

    const page = await login(browser, employee);
    await page.goto("/portal/cuti");
    await page.getByRole("button", { name: "Ajukan cuti" }).click();
    const form = page.getByRole("dialog", { name: "Ajukan cuti atau izin" });
    await choose(page, form, "Jenis", "Sakit");
    await form.getByLabel("Mulai").fill(wibDate(0));
    await form.getByLabel("Selesai").fill(wibDate(1));
    await expect(form.getByRole("status")).toHaveText("2 hari kerja");
    await expect(form.getByText("Lampiran (wajib)")).toBeVisible();
    await form.getByLabel("Alasan").fill(reason);
    await form.getByRole("button", { name: "Ajukan" }).click();
    await expect(form.getByText("Lampirkan surat pendukung.")).toBeVisible();
    await form.getByLabel("File lampiran").setInputFiles({
      name: "surat-dokter.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n"),
    });
    await expect(form.getByText("surat-dokter.pdf")).toBeVisible();
    await expectNoA11yViolations(page);
    await form.getByRole("button", { name: "Ajukan" }).click();
    await toastDone(page, "Pengajuan cuti terkirim.");
    const requested = await requestOf(employee.id, reason);
    expect(requested).toMatchObject({
      status: "menunggu",
      days: 2,
      type_name: "Sakit",
      attachment_type: "application/pdf",
    });
    expect(requested?.attachment_path?.startsWith(`${employee.id}/`)).toBe(true);
    const { data: files } = await adminClient().storage.from("leave-attachments").list(employee.id);
    expect(files?.length).toBe(1);
    const number = requested?.number ?? "";

    const detail = await openLeave(page, `Sakit ${number}`, number);
    await expect(detail.getByRole("link", { name: `Buka lampiran ${number}` })).toBeVisible();
    await detail.getByRole("button", { name: "Batalkan" }).click();
    await page
      .getByRole("dialog", { name: `Batalkan ${number}?` })
      .getByRole("button", { name: "Ya, batalkan" })
      .click();
    await toastDone(page, "Pengajuan cuti dibatalkan.");
    expect((await requestOf(employee.id, reason))?.status).toBe("dibatalkan");
    const { count: open } = await adminClient()
      .from("approval_tasks")
      .select("id", { count: "exact", head: true })
      .eq("doc_type", "cuti")
      .eq("doc_id", requested?.id ?? "")
      .eq("status", "menunggu");
    expect(open).toBe(0);
    await page.context().close();
  });

  test("manajer HR mengatur jenis cuti dan hari libur", async ({ browser }) => {
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-aturan-${stamp}` });
    const name = `Cuti ibadah ${stamp}`;
    const holidayName = `Libur perusahaan ${stamp}`;
    const year = Number(wibDate(0).slice(0, 4)) + 2;
    const holidayOn = `${String(year)}-${String(randomInt(1, 13)).padStart(2, "0")}-${String(randomInt(1, 29)).padStart(2, "0")}`;

    const page = await login(browser, hr);
    await page.goto("/portal/cuti");
    await page.getByRole("button", { name: "Jenis dan aturan" }).click();
    await expect(page.getByRole("listitem", { name: "Jenis Cuti tahunan" })).toBeVisible();
    await page.getByRole("button", { name: "Tambah jenis" }).click();
    const form = page.getByRole("dialog", { name: "Jenis cuti", exact: true });
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(form.getByText("Isi nama jenis minimal 3 karakter.")).toBeVisible();
    await form.getByLabel("Nama jenis").fill(name);
    await form.getByLabel("Batas hari (opsional)").fill("3");
    await expectNoA11yViolations(page);
    await form.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Jenis cuti ditambahkan.");
    const { data: type } = await adminClient()
      .from("leave_types")
      .select("id, max_days, uses_balance, is_active")
      .eq("name", name)
      .single();
    expect(type).toMatchObject({ max_days: 3, uses_balance: false, is_active: true });
    await page
      .getByRole("listitem", { name: `Jenis ${name}` })
      .getByRole("button", { name: "Hapus" })
      .click();
    await page
      .getByRole("dialog", { name: `Hapus ${name}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await toastDone(page, "Jenis cuti dihapus.");
    const { data: removed } = await adminClient()
      .from("leave_types")
      .select("is_active")
      .eq("id", type?.id ?? "")
      .single();
    expect(removed?.is_active).toBe(false);

    await page.getByRole("button", { name: "Hari libur", exact: true }).click();
    await page.getByRole("button", { name: "Tambah hari libur" }).click();
    const holiday = page.getByRole("dialog", { name: "Hari libur", exact: true });
    await holiday.getByLabel("Tanggal").fill(holidayOn);
    await holiday.getByLabel("Nama hari libur").fill(holidayName);
    await choose(page, holiday, "Jenis", "Libur perusahaan");
    await holiday.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Hari libur ditambahkan.");
    const { data: saved } = await adminClient()
      .from("public_holidays")
      .select("name, kind")
      .eq("holiday_on", holidayOn)
      .single();
    expect(saved).toEqual({ name: holidayName, kind: "libur_perusahaan" });
    await expect(page.getByText(holidayName)).toBeVisible();
    await page
      .getByRole("listitem")
      .filter({ hasText: holidayName })
      .getByRole("button", { name: "Hapus" })
      .click();
    await page
      .getByRole("dialog", { name: `Hapus ${holidayName}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await toastDone(page, "Hari libur dihapus.");
    const { count } = await adminClient()
      .from("public_holidays")
      .select("holiday_on", { count: "exact", head: true })
      .eq("holiday_on", holidayOn);
    expect(count).toBe(0);
    await expectResponsive(page);
    await page.context().close();
  });
});

test.describe("Cuti dan izin (akses)", () => {
  test.use({ storageState: storageStateFor("marketing") });

  test("karyawan biasa hanya mengajukan untuk dirinya sendiri", async ({ page }) => {
    await page.goto("/portal/cuti");
    await expect(page.getByRole("heading", { level: 1, name: "Cuti dan izin" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ajukan cuti" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ajukan untuk karyawan" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Saldo karyawan" })).toHaveCount(0);
    await page.getByRole("button", { name: "Jenis dan aturan" }).click();
    await expect(page.getByRole("button", { name: "Tambah jenis" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Aturan cuti" })).toHaveCount(0);
    await page.getByRole("button", { name: "Hari libur", exact: true }).click();
    await expect(page.getByRole("button", { name: "Tambah hari libur" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});
