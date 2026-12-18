import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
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

async function personOf(userId: string): Promise<{ name: string; nip: string }> {
  const admin = adminClient();
  const [{ data: profile }, { data: employee }] = await Promise.all([
    admin.from("profiles").select("full_name").eq("id", userId).single(),
    admin.from("employee_profiles").select("nip").eq("user_id", userId).single(),
  ]);
  return { name: profile?.full_name ?? "", nip: employee?.nip ?? "" };
}

async function letterOf(userId: string, purpose: string) {
  const { data, error } = await adminClient()
    .from("hr_letters")
    .select("id, number, status, body, issued_on, requested_by, reviewed_by, review_note")
    .eq("user_id", userId)
    .eq("purpose", purpose)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function notified(userId: string, kind: "surat_hr_diajukan" | "surat_hr_diputuskan") {
  const { count } = await adminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind);
  return count ?? 0;
}

async function openLetter(page: Page, title: string, number: string): Promise<Locator> {
  const detail = page.getByRole("dialog", { name: title, exact: true });
  const open = await detail
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (open) return detail;
  await page
    .getByRole("listitem", { name: `Surat ${number}` })
    .getByRole("button")
    .first()
    .click();
  await expect(detail).toBeVisible();
  return detail;
}

test.describe("Surat HR", () => {
  test("karyawan meminta surat, HR memeriksa, Direktur Utama menyetujui, karyawan mengunduh PDF", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-surat-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `peminta-surat-${stamp}`,
    });
    const { name } = await personOf(employee.id);
    const purpose = `Pengajuan KPR ke bank ${stamp}`;

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/surat");
    await expect(employeePage.getByRole("heading", { level: 1, name: "Surat" })).toBeVisible();
    await expect(employeePage.getByText("Belum ada surat.")).toBeVisible();
    await expect(employeePage.getByRole("button", { name: "Buat surat" })).toHaveCount(0);
    await expect(employeePage.getByRole("button", { name: "Template" })).toHaveCount(0);
    await expectNoA11yViolations(employeePage);
    await employeePage.getByRole("button", { name: "Minta surat" }).click();
    const form = employeePage.getByRole("dialog", { name: "Minta surat" });
    await form.getByRole("combobox", { name: "Jenis surat", exact: true }).click();
    await expect(employeePage.getByRole("option", { name: "Surat tugas" })).toHaveCount(0);
    await expect(employeePage.getByRole("option", { name: "Surat pengalaman kerja" })).toHaveCount(
      0,
    );
    await employeePage.getByRole("option", { name: "Surat keterangan kerja", exact: true }).click();
    await form.getByLabel("Keperluan").fill("KPR");
    await form.getByRole("button", { name: "Kirim permintaan" }).click();
    await expect(form.getByText("Tulis keperluan surat minimal 5 karakter.")).toBeVisible();
    await form.getByLabel("Keperluan").fill(purpose);
    await expectNoA11yViolations(employeePage);
    await form.getByRole("button", { name: "Kirim permintaan" }).click();
    await toastDone(employeePage, "Permintaan surat terkirim.");
    const requested = await letterOf(employee.id, purpose);
    expect(requested).toMatchObject({ status: "diajukan", body: null, requested_by: employee.id });
    const number = requested?.number ?? "";
    expect(number).toMatch(/^SRT-\d{4}-\d{4,}$/);
    await expect(employeePage.getByRole("listitem", { name: `Surat ${number}` })).toBeVisible();
    await expect.poll(() => notified(hr.id, "surat_hr_diajukan")).toBeGreaterThan(0);
    await expectResponsive(employeePage);

    const hrPage = await login(browser, hr);
    await hrPage.goto(`/portal/surat?surat=${requested?.id ?? ""}`);
    let detail = await openLetter(hrPage, `Surat keterangan kerja ${number}`, number);
    await expect(detail.getByText(purpose)).toBeVisible();
    await detail.getByRole("button", { name: "Periksa" }).click();
    const review = hrPage.getByRole("dialog", { name: `Periksa ${number}` });
    const body = review.getByLabel("Isi surat");
    await expect(body).toHaveValue(new RegExp(name));
    await expect(body).toHaveValue(new RegExp(purpose));
    await expect(body).not.toHaveValue(/\{[a-z_]+\}/);
    const filled = await body.inputValue();
    await body.fill(`${filled}\n\nNama: {nama}`);
    await review.getByRole("button", { name: "Ajukan" }).click();
    await expect(review.getByText("Masih ada isian template yang belum terisi.")).toBeVisible();
    await body.fill(`${filled}\n\nSurat ini diperiksa HR.`);
    await expectNoA11yViolations(hrPage);
    await review.getByRole("button", { name: "Ajukan" }).click();
    await toastDone(hrPage, "Surat diajukan untuk disetujui.");
    const submitted = await letterOf(employee.id, purpose);
    expect(submitted).toMatchObject({ status: "menunggu", reviewed_by: hr.id });
    expect(submitted?.body).toContain("Surat ini diperiksa HR.");
    await expectResponsive(hrPage);
    await hrPage.context().close();

    const owner = await createPortalUser({ role: "owner", prefix: `owner-surat-${stamp}` });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Surat ${number}` });
    await expect(card.getByText("Surat ini diperiksa HR.")).toBeVisible();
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

    await expect.poll(async () => (await letterOf(employee.id, purpose))?.status).toBe("terbit");
    expect((await letterOf(employee.id, purpose))?.issued_on).toBe(wibDate(0));
    const { count: stamps } = await adminClient()
      .from("approval_stamps")
      .select("id", { count: "exact", head: true })
      .eq("doc_type", "surat_hr")
      .eq("doc_id", requested?.id ?? "")
      .eq("decision", "disetujui");
    expect(stamps).toBe(1);
    await expect.poll(() => notified(employee.id, "surat_hr_diputuskan")).toBe(1);

    await employeePage.goto(`/portal/surat?surat=${requested?.id ?? ""}`);
    detail = await openLetter(employeePage, `Surat keterangan kerja ${number}`, number);
    await expect(detail.getByText("Surat ini diperiksa HR.")).toBeVisible();
    const download = employeePage.waitForEvent("download");
    await detail.getByRole("button", { name: "Unduh PDF" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`surat-${number.toLowerCase()}.pdf`);
    const pdf = await readFile(await file.path());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    await expectNoA11yViolations(employeePage);
    await employeePage.context().close();
  });

  test("HR membuat paklaring untuk mantan karyawan, lalu menolak permintaan", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-paklaring-${stamp}` });
    const former = await createPortalUser({ role: "marketing", prefix: `keluar-surat-${stamp}` });
    const { error } = await adminClient()
      .from("profiles")
      .update({ is_active: false })
      .eq("id", former.id);
    if (error) throw new Error(error.message);
    const { name, nip } = await personOf(former.id);
    const purpose = `Melamar kerja di perusahaan lain ${stamp}`;

    const page = await login(browser, hr);
    await page.goto("/portal/surat");
    await page.getByRole("button", { name: "Buat surat" }).click();
    const form = page.getByRole("dialog", { name: "Buat surat" });
    await form.getByRole("button", { name: "Buat surat" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await choose(page, form, "Karyawan", `${name}, ${nip} (sudah keluar)`);
    await form.getByRole("combobox", { name: "Jenis surat", exact: true }).click();
    await expect(page.getByRole("option", { name: "Surat keterangan kerja" })).toHaveCount(0);
    await page.getByRole("option", { name: "Surat pengalaman kerja", exact: true }).click();
    await form.getByLabel("Keperluan").fill(purpose);
    await form.getByRole("button", { name: "Buat surat" }).click();
    await toastDone(page, "Surat dibuat.");
    const created = await letterOf(former.id, purpose);
    expect(created).toMatchObject({ status: "diajukan", requested_by: hr.id });
    const number = created?.number ?? "";

    const detail = await openLetter(page, `Surat pengalaman kerja ${number}`, number);
    await detail.getByRole("button", { name: "Tolak" }).click();
    const reject = page.getByRole("dialog", { name: `Tolak ${number}` });
    await reject.getByLabel("Alasan penolakan").fill("no");
    await reject.getByRole("button", { name: "Tolak permintaan" }).click();
    await expect(reject.getByText("Tulis alasan penolakan minimal 5 karakter.")).toBeVisible();
    await reject.getByLabel("Alasan penolakan").fill("Data masa kerja belum lengkap.");
    await reject.getByRole("button", { name: "Tolak permintaan" }).click();
    await toastDone(page, "Permintaan surat ditolak.");
    expect(await letterOf(former.id, purpose)).toMatchObject({
      status: "ditolak",
      review_note: "Data masa kerja belum lengkap.",
    });
    await page.getByRole("button", { name: /^Ditolak dan dibatalkan/ }).click();
    await expect(page.getByRole("listitem", { name: `Surat ${number}` })).toBeVisible();
    await page.context().close();
  });

  test("HR mengelola template surat", async ({ browser }) => {
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-template-${stamp}` });
    const title = `Surat domisili kerja ${stamp}`;
    const page = await login(browser, hr);
    await page.goto("/portal/surat");
    await page.getByRole("button", { name: "Template" }).click();
    await expect(page.getByRole("listitem", { name: "Jenis surat Surat tugas" })).toBeVisible();
    await page.getByRole("button", { name: "Tambah jenis surat" }).click();
    const form = page.getByRole("dialog", { name: "Jenis surat", exact: true });
    await form.getByLabel("Nama surat").fill(title);
    await choose(page, form, "Untuk", "Karyawan aktif");
    await form.getByLabel("Template").fill("Menerangkan bahwa {nama} tinggal di {alamat}.");
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(
      form.getByText("Ada isian yang tidak dikenal. Pakai isian dari daftar."),
    ).toBeVisible();
    await form.getByLabel("Template").fill("Menerangkan bahwa {nama} bekerja di {perusahaan}.");
    await expectNoA11yViolations(page);
    await form.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Jenis surat ditambahkan.");
    const { data: type } = await adminClient()
      .from("hr_letter_types")
      .select("id, subject, self_service, is_active")
      .eq("name", title)
      .single();
    expect(type).toMatchObject({ subject: "aktif", is_active: true });

    await page
      .getByRole("listitem", { name: `Jenis surat ${title}` })
      .getByRole("button", { name: "Hapus" })
      .click();
    await page
      .getByRole("dialog", { name: `Hapus ${title}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await toastDone(page, "Jenis surat dihapus.");
    const { data: removed } = await adminClient()
      .from("hr_letter_types")
      .select("is_active")
      .eq("id", type?.id ?? "")
      .single();
    expect(removed?.is_active).toBe(false);
    await expectResponsive(page);
    await page.context().close();
  });
});

test.describe("Surat HR (akses)", () => {
  test.use({ storageState: storageStateFor("marketing") });

  test("karyawan tidak bisa membuat surat untuk orang lain atau mengubah template", async ({
    page,
  }) => {
    await page.goto("/portal/surat");
    await expect(page.getByRole("heading", { level: 1, name: "Surat" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Buat surat" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Template" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Minta surat" })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
