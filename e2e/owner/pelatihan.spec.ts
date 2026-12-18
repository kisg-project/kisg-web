import { randomUUID } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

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

async function openDetail(page: Page, title: string): Promise<Locator> {
  const detail = page.getByRole("dialog", { name: title, exact: true });
  const open = await detail
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (open) return detail;
  await page
    .getByRole("listitem", { name: `Pelatihan ${title}` })
    .getByRole("button")
    .first()
    .click();
  await expect(detail).toBeVisible();
  return detail;
}

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

async function approve(page: Page, number: string) {
  await page.goto("/portal/persetujuan");
  const card = page.getByRole("listitem", { name: `Pengajuan pelatihan ${number}` });
  await expect(card.getByText("Biaya", { exact: false }).first()).toBeVisible();
  await expectNoA11yViolations(page);
  await card.getByRole("button", { name: "Setujui" }).click();
  await page
    .getByRole("dialog", { name: "Setujui pengajuan" })
    .getByRole("button", { name: "Setujui" })
    .click();
  await page
    .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
    .getByRole("button", { name: "Ambil foto (mode uji)" })
    .click();
}

async function requestOf(userId: string, title: string) {
  const { data, error } = await adminClient()
    .from("training_requests")
    .select("id, number, status, cost, program_id")
    .eq("user_id", userId)
    .eq("title", title)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

test.describe("Pelatihan", () => {
  test("HR membuat pelatihan, memilih peserta, mencatat hasil, karyawan mengunggah sertifikat", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const admin = adminClient();
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-pelatihan-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `peserta-plt-${stamp}`,
    });
    const absent = await createPortalUser({ role: "marketing", prefix: `absen-plt-${stamp}` });
    const name = await nameOf(employee.id);
    const absentName = await nameOf(absent.id);
    const typeName = `Sertifikat Pelatihan Uji ${stamp}`;
    const { data: type, error: typeError } = await admin
      .from("certificate_types")
      .insert({ name: typeName, valid_months: 24 })
      .select("id")
      .single();
    if (typeError) throw new Error(typeError.message);
    const title = `K3 Dasar Uji ${stamp}`;

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/pelatihan");
    await expect(hrPage.getByRole("heading", { level: 1, name: "Pelatihan" })).toBeVisible();
    await hrPage.getByRole("button", { name: "Tambah pelatihan" }).click();
    const form = hrPage.getByRole("dialog", { name: "Pelatihan", exact: true });
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(form.getByText("Isi nama pelatihan minimal 3 karakter.")).toBeVisible();
    await form.getByLabel("Nama pelatihan").fill(title);
    await choose(hrPage, form, "Jenis pelatihan", "Eksternal");
    await form.getByLabel("Penyelenggara").fill("Balai K3 Bekasi");
    await form.getByLabel("Tanggal mulai").fill(wibDate(8));
    await form.getByLabel("Tanggal selesai").fill(wibDate(7));
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(
      form.getByText("Tanggal selesai tidak boleh sebelum tanggal mulai."),
    ).toBeVisible();
    await form.getByLabel("Tanggal mulai").fill(wibDate(7));
    await form.getByLabel("Tanggal selesai").fill(wibDate(8));
    await form.getByLabel("Biaya per orang").fill("500000");
    await choose(hrPage, form, "Sertifikat yang didapat", typeName);
    await expectNoA11yViolations(hrPage);
    await form.getByRole("button", { name: "Simpan" }).click();
    await toastDone(hrPage, "Pelatihan ditambahkan.");
    const { data: program } = await admin
      .from("training_programs")
      .select("id, status, cost_per_person, certificate_type_id, starts_on")
      .eq("title", title)
      .single();
    expect(program).toMatchObject({
      status: "terjadwal",
      cost_per_person: 500000,
      certificate_type_id: type.id,
      starts_on: wibDate(7),
    });
    await expectNoA11yViolations(hrPage);
    await expectResponsive(hrPage);

    let detail = await openDetail(hrPage, title);
    await detail.getByRole("button", { name: "Peserta", exact: true }).click();
    const picker = hrPage.getByRole("dialog", { name: `Peserta ${title}` });
    for (const person of [name, absentName]) {
      await picker.getByLabel("Cari karyawan atau NIP").fill(person);
      await picker.getByRole("checkbox", { name: new RegExp(`^${escape(person)}`) }).check();
    }
    await expect(picker.getByText("2 peserta dipilih")).toBeVisible();
    await picker.getByRole("button", { name: "Simpan" }).click();
    await toastDone(hrPage, "Peserta disimpan.");
    const { data: participants } = await admin
      .from("training_participants")
      .select("user_id, attendance")
      .eq("program_id", program?.id ?? "");
    expect(participants).toHaveLength(2);
    await expect
      .poll(async () => {
        const { count } = await admin
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", employee.id)
          .eq("kind", "pelatihan_peserta");
        return count;
      })
      .toBe(1);

    detail = await openDetail(hrPage, title);
    await detail
      .getByRole("listitem", { name: `Peserta ${name}` })
      .getByRole("button", { name: "Catat hasil" })
      .click();
    const result = hrPage.getByRole("dialog", { name: `Hasil ${name}` });
    await choose(hrPage, result, "Kehadiran", "Hadir");
    await choose(hrPage, result, "Hasil", "Lulus");
    await result.getByLabel("Nilai (0 sampai 100)").fill("120");
    await result.getByRole("button", { name: "Simpan" }).click();
    await expect(result.getByText("Nilai antara 0 dan 100.")).toBeVisible();
    await result.getByLabel("Nilai (0 sampai 100)").fill("88");
    await result.getByRole("button", { name: "Simpan" }).click();
    await toastDone(hrPage, "Hasil pelatihan disimpan.");

    detail = await openDetail(hrPage, title);
    await detail.getByRole("button", { name: "Akhiri", exact: true }).click();
    const closing = hrPage.getByRole("dialog", { name: `Akhiri ${title}` });
    await choose(hrPage, closing, "Akhiri sebagai", "Selesai");
    await closing.getByRole("button", { name: "Akhiri pelatihan" }).click();
    await expect(
      closing.getByText("Catat kehadiran semua peserta sebelum menutup pelatihan."),
    ).toBeVisible();
    await closing.getByRole("button", { name: "Batal" }).click();
    await expect(closing).toBeHidden();

    detail = await openDetail(hrPage, title);
    await detail
      .getByRole("listitem", { name: `Peserta ${absentName}` })
      .getByRole("button", { name: "Catat hasil" })
      .click();
    const absentResult = hrPage.getByRole("dialog", { name: `Hasil ${absentName}` });
    await choose(hrPage, absentResult, "Kehadiran", "Tidak hadir");
    await absentResult.getByRole("button", { name: "Simpan" }).click();
    await toastDone(hrPage, "Hasil pelatihan disimpan.");

    detail = await openDetail(hrPage, title);
    await detail.getByRole("button", { name: "Akhiri", exact: true }).click();
    await choose(hrPage, closing, "Akhiri sebagai", "Selesai");
    await closing.getByRole("button", { name: "Akhiri pelatihan" }).click();
    await toastDone(hrPage, "Pelatihan diakhiri.");
    const { data: closed } = await admin
      .from("training_programs")
      .select("status")
      .eq("id", program?.id ?? "")
      .single();
    expect(closed?.status).toBe("selesai");
    const { data: scored } = await admin
      .from("training_participants")
      .select("attendance, result, score")
      .eq("program_id", program?.id ?? "")
      .eq("user_id", employee.id)
      .single();
    expect(scored).toEqual({ attendance: "hadir", result: "lulus", score: 88 });

    const employeePage = await login(browser, employee);
    await employeePage.goto(`/portal/pelatihan?pelatihan=${program?.id ?? ""}`);
    const mine = employeePage.getByRole("dialog", { name: title, exact: true });
    await expect(mine).toBeVisible();
    await expect(mine.getByRole("listitem", { name: `Peserta ${absentName}` })).toHaveCount(0);
    await mine.getByRole("button", { name: "Unggah sertifikat" }).click();
    const upload = employeePage.getByRole("dialog", { name: "Unggah sertifikat pelatihan" });
    await upload.getByRole("button", { name: "Simpan" }).click();
    await expect(upload.getByText("Pilih foto atau PDF sertifikat.")).toBeVisible();
    await upload.getByLabel("File sertifikat").setInputFiles({
      name: "k3.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await upload.getByLabel("Tanggal terbit (opsional)").fill(wibDate(0));
    await expectNoA11yViolations(employeePage);
    await upload.getByRole("button", { name: "Simpan" }).click();
    await toastDone(employeePage, "Sertifikat pelatihan tersimpan.");
    const { data: holder } = await admin
      .from("training_participants")
      .select("certificate_document_id")
      .eq("program_id", program?.id ?? "")
      .eq("user_id", employee.id)
      .single();
    const { data: certificate } = await admin
      .from("employee_documents")
      .select("user_id, kind, certificate_type_id, note, issued_on")
      .eq("id", holder?.certificate_document_id ?? "")
      .single();
    expect(certificate).toEqual({
      user_id: employee.id,
      kind: "sertifikat",
      certificate_type_id: type.id,
      note: title,
      issued_on: wibDate(0),
    });
    await expect(
      (await openDetail(employeePage, title)).getByRole("link", { name: "Lihat sertifikat" }),
    ).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await expectResponsive(employeePage);

    for (const page of [hrPage, employeePage]) await page.context().close();
  });

  test("karyawan mengajukan pelatihan berbayar, atasan lalu Direktur Utama menyetujui", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const stamp = randomUUID().slice(0, 6);
    const manager = await createPortalUser({
      role: "site_manager",
      prefix: `atasan-plt-${stamp}`,
    });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `pengaju-plt-${stamp}`,
    });
    await setManager(employee.id, manager.id);
    const title = `Kursus AutoCAD Uji ${stamp}`;

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/pelatihan");
    await employeePage.getByRole("button", { name: /^Pengajuan/ }).click();
    await expect(employeePage.getByText("Belum ada pengajuan pelatihan.")).toBeVisible();
    await expect(employeePage.getByRole("button", { name: "Tambah pelatihan" })).toHaveCount(0);
    await employeePage.getByRole("button", { name: "Ajukan pelatihan" }).click();
    const form = employeePage.getByRole("dialog", { name: "Ajukan pelatihan" });
    await form.getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(form.getByText("Isi nama pelatihan minimal 3 karakter.")).toBeVisible();
    await form.getByLabel("Nama pelatihan").fill(title);
    await choose(employeePage, form, "Jenis pelatihan", "Eksternal");
    await form.getByLabel("Penyelenggara").fill("Lembaga Kursus Bekasi");
    await form.getByLabel("Tanggal mulai").fill(wibDate(10));
    await form.getByLabel("Tanggal selesai").fill(wibDate(12));
    await form.getByLabel("Biaya per orang").fill("1500000");
    await form.getByLabel("Alasan dan manfaat").fill("Perlu");
    await form.getByRole("button", { name: "Kirim pengajuan" }).click();
    await expect(
      form.getByText("Tulis alasan dan manfaat pelatihan minimal 10 karakter."),
    ).toBeVisible();
    await form.getByLabel("Alasan dan manfaat").fill("Untuk membaca dan merevisi gambar kerja");
    await expectNoA11yViolations(employeePage);
    await form.getByRole("button", { name: "Kirim pengajuan" }).click();
    await toastDone(employeePage, "Pengajuan pelatihan terkirim.");
    const submitted = await requestOf(employee.id, title);
    expect(submitted).toMatchObject({ status: "menunggu", cost: 1500000, program_id: null });
    const number = submitted?.number ?? "";
    expect(number).toMatch(/^PLT-\d{4}-\d{4,}$/);
    await expect(employeePage.getByRole("listitem", { name: `Pengajuan ${number}` })).toBeVisible();
    await expectResponsive(employeePage);

    const managerPage = await login(browser, manager, true);
    await approve(managerPage, number);
    await expect(
      managerPage.getByText("Disetujui, diteruskan ke penyetuju berikutnya."),
    ).toBeVisible();
    await managerPage.context().close();
    expect((await requestOf(employee.id, title))?.status).toBe("menunggu");

    const owner = await createPortalUser({ role: "owner", prefix: `owner-plt-${stamp}` });
    const ownerPage = await login(browser, owner, true);
    await approve(ownerPage, number);
    await expect(ownerPage.getByText("Pengajuan disetujui.")).toBeVisible();
    await ownerPage.context().close();

    await expect.poll(async () => (await requestOf(employee.id, title))?.status).toBe("disetujui");
    const approved = await requestOf(employee.id, title);
    const { data: program } = await adminClient()
      .from("training_programs")
      .select("id, status, cost_per_person, training_participants(user_id)")
      .eq("request_id", approved?.id ?? "")
      .single();
    expect(program).toMatchObject({
      status: "terjadwal",
      cost_per_person: 1500000,
      training_participants: [{ user_id: employee.id }],
    });
    await expect
      .poll(async () => {
        const { count } = await adminClient()
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", employee.id)
          .eq("kind", "pelatihan_diputuskan");
        return count;
      })
      .toBe(1);

    await employeePage.reload();
    await expect(employeePage.getByRole("listitem", { name: `Pelatihan ${title}` })).toBeVisible();
    await employeePage.context().close();
  });

  test("karyawan membatalkan pengajuan yang masih menunggu", async ({ browser }) => {
    const stamp = randomUUID().slice(0, 6);
    const employee = await createPortalUser({ role: "marketing", prefix: `batal-plt-${stamp}` });
    const title = `Seminar Uji ${stamp}`;
    const page = await login(browser, employee);
    await page.goto("/portal/pelatihan");
    await page.getByRole("button", { name: /^Pengajuan/ }).click();
    await page.getByRole("button", { name: "Ajukan pelatihan" }).click();
    const form = page.getByRole("dialog", { name: "Ajukan pelatihan" });
    await form.getByLabel("Nama pelatihan").fill(title);
    await choose(page, form, "Jenis pelatihan", "Internal");
    await form.getByLabel("Penyelenggara").fill("Tim marketing");
    await form.getByLabel("Tanggal mulai").fill(wibDate(3));
    await form.getByLabel("Tanggal selesai").fill(wibDate(3));
    await form.getByLabel("Alasan dan manfaat").fill("Belajar teknik presentasi unit");
    await form.getByRole("button", { name: "Kirim pengajuan" }).click();
    await toastDone(page, "Pengajuan pelatihan terkirim.");
    const number = (await requestOf(employee.id, title))?.number ?? "";

    await page
      .getByRole("listitem", { name: `Pengajuan ${number}` })
      .getByRole("button")
      .first()
      .click();
    await page
      .getByRole("dialog", { name: `Pengajuan ${number}` })
      .getByRole("button", { name: "Batalkan" })
      .click();
    await page
      .getByRole("dialog", { name: `Batalkan ${number}?` })
      .getByRole("button", { name: "Ya, batalkan" })
      .click();
    await toastDone(page, "Pengajuan dibatalkan.");
    expect((await requestOf(employee.id, title))?.status).toBe("dibatalkan");
    const { count } = await adminClient()
      .from("approval_tasks")
      .select("id", { count: "exact", head: true })
      .eq("doc_type", "pelatihan")
      .eq("doc_id", (await requestOf(employee.id, title))?.id ?? "")
      .eq("status", "menunggu");
    expect(count).toBe(0);
    await page.context().close();
  });
});

test.describe("Pelatihan (akses)", () => {
  test.use({ storageState: storageStateFor("marketing") });

  test("karyawan biasa tidak bisa membuat program pelatihan", async ({ page }) => {
    await page.goto("/portal/pelatihan");
    await expect(page.getByRole("heading", { level: 1, name: "Pelatihan" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tambah pelatihan" })).toHaveCount(0);
    await expect(page.getByText("Tidak ada pelatihan akan datang.")).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
