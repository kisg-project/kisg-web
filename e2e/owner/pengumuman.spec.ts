import { randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

async function announcementOf(title: string) {
  const { data, error } = await adminClient()
    .from("announcements")
    .select(
      "id, title, audience, roles, location_ids, must_read, publish_at, notified_at, withdrawn_at",
    )
    .eq("title", title)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function notifiedCount(userId: string, id: string) {
  const { count } = await adminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", "pengumuman")
    .like("href", `%${id}%`);
  return count ?? 0;
}

async function readAt(userId: string, id: string) {
  const { data } = await adminClient()
    .from("announcement_reads")
    .select("read_at")
    .eq("announcement_id", id)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.read_at ?? null;
}

async function workLocationFor(userId: string, name: string): Promise<string> {
  const admin = adminClient();
  const { data, error } = await admin
    .from("work_locations")
    .insert({ name, kind: "kantor", lat: -6.2, lng: 107, radius_m: 100 })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const { error: linkError } = await admin
    .from("employee_profiles")
    .update({ work_location_id: data.id })
    .eq("user_id", userId);
  if (linkError) throw new Error(linkError.message);
  return data.id;
}

async function openManage(page: Page) {
  await page.goto("/portal/pengumuman");
  await page.getByRole("button", { name: "Kelola", exact: true }).click();
  await expect(page.getByRole("button", { name: "Buat pengumuman" })).toBeVisible();
}

async function openManaged(page: Page, title: string) {
  await page
    .getByRole("listitem", { name: `Kelola ${title}` })
    .getByRole("button")
    .first()
    .click();
  const detail = page.getByRole("dialog", { name: title, exact: true });
  await expect(detail).toBeVisible();
  return detail;
}

test.describe("Pengumuman", () => {
  test("HR menerbitkan pengumuman wajib dibaca berlampiran ke satu lokasi, karyawan menandai sudah dibaca, HR melihat pembaca lalu menarik", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-png-${stamp}` });
    const employee = await createPortalUser({ role: "marketing", prefix: `png-lokasi-${stamp}` });
    const outsider = await createPortalUser({ role: "marketing", prefix: `png-luar-${stamp}` });
    const location = `Kantor Pengumuman ${stamp}`;
    await workLocationFor(employee.id, location);
    const title = `Libur akhir tahun ${stamp}`;
    const body = "Kantor libur tanggal 31 Desember. Masuk kembali 2 Januari.";

    const hrPage = await login(browser, hr);
    await openManage(hrPage);
    await hrPage.getByRole("button", { name: "Buat pengumuman" }).click();
    const form = hrPage.getByRole("dialog", { name: "Buat pengumuman" });
    await form.getByRole("button", { name: "Terbitkan" }).click();
    await expect(form.getByText("Isi judul minimal 3 karakter.")).toBeVisible();
    await expect(form.getByText("Isi pengumuman minimal 10 karakter.")).toBeVisible();
    await form.getByLabel("Judul").fill(title);
    await form.getByLabel("Isi pengumuman").fill(body);
    await form.getByRole("combobox", { name: "Penerima" }).click();
    await hrPage.getByRole("option", { name: "Per lokasi kerja" }).click();
    await form.getByRole("button", { name: "Terbitkan" }).click();
    await expect(form.getByText("Pilih minimal satu lokasi kerja.")).toBeVisible();
    await form.getByRole("checkbox", { name: location }).check();
    await form.getByRole("checkbox", { name: /^Wajib dibaca/ }).check();
    await form.getByLabel("File lampiran").setInputFiles({
      name: "jadwal-libur.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(
      form.getByRole("list", { name: "Lampiran" }).getByText("jadwal-libur.pdf"),
    ).toBeVisible();
    await expectNoA11yViolations(hrPage);
    await form.getByRole("button", { name: "Terbitkan" }).click();
    await toastDone(hrPage, "Pengumuman diterbitkan.");

    const saved = await announcementOf(title);
    expect(saved).toMatchObject({ audience: "lokasi", must_read: true, withdrawn_at: null });
    expect(saved?.notified_at).not.toBeNull();
    const id = saved?.id ?? "";
    const { data: files } = await adminClient()
      .from("announcement_files")
      .select("id, name, mime")
      .eq("announcement_id", id);
    expect(files).toEqual([
      expect.objectContaining({ name: "jadwal-libur.pdf", mime: "application/pdf" }),
    ]);
    await expect.poll(() => notifiedCount(employee.id, id)).toBe(1);
    expect(await notifiedCount(outsider.id, id)).toBe(0);
    await expect(hrPage.getByRole("listitem", { name: `Kelola ${title}` })).toBeVisible();
    await expectResponsive(hrPage);

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal");
    const card = employeePage.getByRole("article", { name: `Wajib dibaca: ${title}` });
    await expect(card).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await card.getByRole("link", { name: "Baca selengkapnya" }).click();
    await expect(employeePage).toHaveURL(new RegExp(`/portal/pengumuman\\?pengumuman=${id}`));
    const detail = employeePage.getByRole("dialog", { name: title, exact: true });
    await expect(detail.getByText(body)).toBeVisible();
    const link = detail.getByRole("link", { name: /jadwal-libur\.pdf/ });
    const href = (await link.getAttribute("href")) ?? "";
    const response = await employeePage.request.get(href);
    expect(response.ok()).toBe(true);
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
    expect(await readAt(employee.id, id)).toBeNull();
    await detail.getByRole("button", { name: `Sudah dibaca: ${title}` }).click();
    await toastDone(employeePage, "Ditandai sudah dibaca.");
    await expect.poll(() => readAt(employee.id, id)).not.toBeNull();
    await employeePage.goto("/portal");
    await expect(employeePage.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(employeePage.getByRole("article", { name: `Wajib dibaca: ${title}` })).toHaveCount(
      0,
    );

    const outsiderPage = await login(browser, outsider);
    await outsiderPage.goto(`/portal/pengumuman?pengumuman=${id}`);
    await expect(outsiderPage.getByRole("heading", { level: 1, name: "Pengumuman" })).toBeVisible();
    await expect(outsiderPage.getByRole("listitem", { name: `Pengumuman ${title}` })).toHaveCount(
      0,
    );
    expect((await outsiderPage.request.get(href)).status()).toBe(404);
    await outsiderPage.context().close();

    await hrPage.reload();
    await hrPage.getByRole("button", { name: "Kelola", exact: true }).click();
    const managed = await openManaged(hrPage, title);
    await managed.getByRole("button", { name: "Pembaca" }).click();
    const readers = hrPage.getByRole("dialog", { name: `Pembaca ${title}` });
    await expect(
      readers.getByRole("region", { name: "Sudah membaca" }).getByText(employee.fullName),
    ).toBeVisible();
    await expect(
      readers.getByRole("region", { name: "Belum membaca" }).getByText("Tidak ada."),
    ).toBeVisible();
    await expectNoA11yViolations(hrPage);
    await readers.getByRole("button", { name: "Tutup" }).click();
    await expect(readers).toBeHidden();

    await managed.getByRole("button", { name: "Tarik" }).click();
    await hrPage
      .getByRole("dialog", { name: `Tarik ${title}?` })
      .getByRole("button", { name: "Ya, tarik" })
      .click();
    await toastDone(hrPage, "Pengumuman ditarik.");
    expect((await announcementOf(title))?.withdrawn_at).not.toBeNull();
    await hrPage.context().close();

    await employeePage.goto("/portal/pengumuman");
    await expect(employeePage.getByRole("listitem", { name: `Pengumuman ${title}` })).toHaveCount(
      0,
    );
    await employeePage.context().close();
  });

  test("HR menjadwalkan pengumuman untuk satu role, mengubahnya, lalu pengumuman tayang saat waktunya tiba", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-jadwal-${stamp}` });
    const finance = await createPortalUser({ role: "finance", prefix: `png-keuangan-${stamp}` });
    const title = `Tutup buku tahunan ${stamp}`;
    const later = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() + 3 * 86_400_000));

    const page = await login(browser, hr);
    await openManage(page);
    await page.getByRole("button", { name: "Buat pengumuman" }).click();
    const form = page.getByRole("dialog", { name: "Buat pengumuman" });
    await form.getByLabel("Judul").fill(title);
    await form
      .getByLabel("Isi pengumuman")
      .fill("Semua tagihan tahun ini diserahkan paling lambat tanggal 28.");
    await form.getByRole("combobox", { name: "Penerima" }).click();
    await page.getByRole("option", { name: "Per role" }).click();
    await form.getByRole("checkbox", { name: "Keuangan", exact: true }).check();
    await form.getByRole("checkbox", { name: "Jadwalkan tayang" }).check();
    await form.getByRole("button", { name: "Jadwalkan" }).click();
    await expect(form.getByText("Pilih tanggal dan jam tayang.")).toBeVisible();
    await form.getByLabel("Tayang pada (WIB)").fill(`${later}T08:00`);
    await form.getByRole("button", { name: "Jadwalkan" }).click();
    await toastDone(page, "Pengumuman dijadwalkan.");

    const scheduled = await announcementOf(title);
    expect(scheduled).toMatchObject({ audience: "role", roles: ["finance"], notified_at: null });
    expect(new Date(scheduled?.publish_at ?? "").toISOString()).toBe(
      new Date(`${later}T08:00:00+07:00`).toISOString(),
    );
    const id = scheduled?.id ?? "";
    const item = page.getByRole("listitem", { name: `Kelola ${title}` });
    await expect(item.getByText("Terjadwal", { exact: true })).toBeVisible();

    const financePage = await login(browser, finance);
    await financePage.goto("/portal/pengumuman");
    await expect(financePage.getByRole("listitem", { name: `Pengumuman ${title}` })).toHaveCount(0);

    const detail = await openManaged(page, title);
    await expect(detail.getByRole("button", { name: "Pembaca" })).toHaveCount(0);
    await detail.getByRole("button", { name: "Ubah" }).click();
    const edit = page.getByRole("dialog", { name: `Ubah ${title}` });
    const renamed = `${title} diperbarui`;
    await edit.getByLabel("Judul").fill(renamed);
    await expectNoA11yViolations(page);
    await edit.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Pengumuman disimpan.");
    expect((await announcementOf(renamed))?.id).toBe(id);

    const admin = adminClient();
    const { error } = await admin
      .from("announcements")
      .update({ publish_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
    const { error: publishError } = await admin.rpc("publish_due_announcements");
    if (publishError) throw new Error(publishError.message);
    expect((await announcementOf(renamed))?.notified_at).not.toBeNull();
    await expect.poll(() => notifiedCount(finance.id, id)).toBe(1);

    await financePage.goto(`/portal/pengumuman?pengumuman=${id}`);
    const opened = financePage.getByRole("dialog", { name: renamed, exact: true });
    await expect(opened).toBeVisible();
    await expect(opened.getByRole("button", { name: `Sudah dibaca: ${renamed}` })).toHaveCount(0);
    await expect.poll(() => readAt(finance.id, id)).not.toBeNull();
    await expectNoA11yViolations(financePage);
    await expectResponsive(financePage);
    await financePage.context().close();
    await page.context().close();
  });
});

test.describe("Pengumuman (akses)", () => {
  test.use({ storageState: storageStateFor("marketing") });

  test("karyawan hanya membaca, tidak bisa membuat atau mengunggah lampiran", async ({ page }) => {
    await page.goto("/portal/pengumuman");
    await expect(page.getByRole("heading", { level: 1, name: "Pengumuman" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Kelola", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Buat pengumuman" })).toHaveCount(0);
    const response = await page.request.post("/portal/pengumuman/lampiran", {
      multipart: { file: { name: "a.pdf", mimeType: "application/pdf", buffer: PDF } },
    });
    expect(response.status()).toBe(403);
    await expectNoA11yViolations(page);
  });
});
