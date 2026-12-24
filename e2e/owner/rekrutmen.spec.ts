import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser, uniqueEmail } from "../factories/users";
import { waitForEmail } from "../fixtures/mailpit";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

function jakartaDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
}

async function seedApplication() {
  const supabase = adminClient();
  const slug = `rekrut-${randomUUID().slice(0, 8)}`;
  const title = `Staf ${slug}`;
  const { data: career, error } = await supabase
    .from("careers")
    .insert({ slug, title, content_status: "terbit" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const fullName = `Pelamar ${randomUUID().slice(0, 6)}`;
  const email = uniqueEmail("pelamar");
  const path = `${career.id}/${randomUUID()}.pdf`;
  await supabase.storage
    .from("job-applications")
    .upload(path, Buffer.from("%PDF-1.4\n%%EOF\n"), { contentType: "application/pdf" });
  const { data: application, error: insertError } = await supabase
    .from("job_applications")
    .insert({
      career_id: career.id,
      full_name: fullName,
      phone: "+6281299990000",
      email,
      cv_path: path,
      consent_pdp_at: new Date().toISOString(),
      consent_text_version: "e2e",
    })
    .select("id")
    .single();
  if (insertError) throw new Error(insertError.message);
  return { id: application.id, careerTitle: title, fullName, email };
}

async function openCard(page: Page, name: string) {
  await page
    .getByRole("listitem", { name })
    .getByRole("button", { name: /^Lihat detail/ })
    .click();
  return page.getByRole("dialog", { name, exact: true });
}

async function stage(page: Page, label: string) {
  await page
    .getByRole("group", { name: "Tahap" })
    .getByRole("button", { name: new RegExp(`^${label}`) })
    .click();
}

test.describe("Rekrutmen (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("lamaran diseleksi, diwawancara, dinilai, diberi offering letter, lalu dijadikan karyawan", async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    const application = await seedApplication();
    const interviewer = await createPortalUser({ role: "site_manager", prefix: "pewawancara" });

    await page.goto("/portal/rekrutmen");
    await expect(page.getByRole("heading", { level: 1, name: "Rekrutmen" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    let detail = await openCard(page, application.fullName);
    await expect(detail.getByRole("link", { name: "Buka CV" })).toHaveAttribute(
      "href",
      `/portal/rekrutmen/cv?lamaran=${application.id}`,
    );
    await detail.getByRole("button", { name: "Pindah tahap" }).click();
    let form = page.getByRole("form", { name: `Pindah tahap ${application.fullName}` });
    await form.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(form.getByText("Pilih tahap.")).toBeVisible();
    await choose(page, form, "Tahap baru", "Seleksi berkas");
    await form.getByLabel("Catatan").fill("Berkas lengkap");
    await form.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(page.getByText("Tahap lamaran diubah.")).toBeVisible();

    await stage(page, "Seleksi berkas");
    detail = await openCard(page, application.fullName);
    await detail.getByRole("button", { name: "Jadwalkan wawancara" }).click();
    form = page.getByRole("form", { name: `Jadwalkan wawancara ${application.fullName}` });
    await form.getByRole("button", { name: "Jadwalkan" }).click();
    await expect(form.getByText("Pilih pewawancara.")).toBeVisible();
    await form.getByLabel("Tanggal").fill(jakartaDate(2));
    await form.getByLabel("Jam (WIB)").fill("10:00");
    await choose(page, form, "Cara", "Tatap muka");
    await form.getByLabel("Tempat").fill("Kantor KIS Bekasi Utara");
    await choose(page, form, "Pewawancara", interviewer.fullName);
    await form.getByRole("button", { name: "Jadwalkan" }).click();
    await expect(page.getByText("Wawancara dijadwalkan. Email terkirim ke pelamar.")).toBeVisible();
    const invite = await waitForEmail(
      application.email,
      `Undangan wawancara ${application.careerTitle}`,
    );
    expect(invite.text).toContain("Kantor KIS Bekasi Utara");

    const supabase = adminClient();
    await expect
      .poll(async () => {
        const { data: notice } = await supabase
          .from("notifications")
          .select("kind, href")
          .eq("user_id", interviewer.id)
          .eq("kind", "wawancara_dijadwalkan")
          .maybeSingle();
        return notice?.href;
      })
      .toBe("/portal/wawancara");

    const interviewerContext = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const interviewerPage = await interviewerContext.newPage();
    await interviewerPage.goto("/portal/login");
    await loginViaForm(interviewerPage, interviewer);
    await expect(interviewerPage).not.toHaveURL(/\/login/);
    await interviewerPage.goto("/portal/wawancara");
    await expect(
      interviewerPage.getByRole("heading", { level: 1, name: "Wawancara saya" }),
    ).toBeVisible();
    await expectNoA11yViolations(interviewerPage);
    const mine = await openCard(interviewerPage, application.fullName);
    await mine.getByRole("button", { name: /^Beri nilai/ }).click();
    const score = interviewerPage.getByRole("form", { name: /^Nilai wawancara/ });
    await score.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(score.getByText("Pilih nilai.")).toBeVisible();
    await choose(interviewerPage, score, "Nilai", "4 dari 5");
    await choose(interviewerPage, score, "Hasil", "Lolos");
    await score.getByLabel("Catatan penilaian").fill("Komunikasi jelas");
    await score.getByRole("button", { name: "Simpan nilai" }).click();
    await expect(interviewerPage.getByText("Nilai wawancara disimpan.")).toBeVisible();
    await interviewerPage.goto("/portal/rekrutmen");
    await expect(
      interviewerPage.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await interviewerContext.close();

    await page.reload();
    await stage(page, "Wawancara");
    detail = await openCard(page, application.fullName);
    await expect(detail.getByText("Lolos, nilai 4")).toBeVisible();
    await detail.getByRole("button", { name: "Buat offering letter" }).click();
    form = page.getByRole("form", { name: `Buat offering letter ${application.fullName}` });
    await choose(page, form, "Status kerja", "Kontrak");
    await form.getByLabel("Mulai kerja").fill(jakartaDate(14));
    await form.getByLabel("Gaji pokok per bulan").fill("5500000");
    await form.getByLabel("Batas jawaban").fill(jakartaDate(7));
    await form.getByRole("button", { name: "Simpan offering letter" }).click();
    await expect(form.getByText("Isi tanggal berakhir.")).toBeVisible();
    await form.getByLabel("Tanggal berakhir").fill(jakartaDate(380));
    await form.getByRole("button", { name: "Simpan offering letter" }).click();
    await expect(
      page.getByText(/^Offering letter OL-\d{4}-\d{4} disimpan\. Email terkirim/),
    ).toBeVisible();
    const offerMail = await waitForEmail(
      application.email,
      `Penawaran kerja ${application.careerTitle}`,
    );
    expect(offerMail.html).toContain(application.fullName);

    const { data: offer } = await supabase
      .from("job_offers")
      .select("number, monthly_salary, sent_at, employment_status")
      .eq("application_id", application.id)
      .single();
    expect(offer?.monthly_salary).toBe(5_500_000);
    expect(offer?.employment_status).toBe("kontrak");
    expect(offer?.sent_at).not.toBeNull();

    await stage(page, "Penawaran");
    detail = await openCard(page, application.fullName);
    const download = page.waitForEvent("download");
    await detail.getByRole("button", { name: "Unduh offering letter" }).click();
    expect((await download).suggestedFilename()).toMatch(/^offering-letter-ol-\d{4}-\d{4}\.pdf$/);

    await detail.getByRole("button", { name: "Jadikan karyawan" }).click();
    const hire = page.getByRole("form", { name: "Jadikan karyawan" });
    await expect(hire.getByLabel("Nama lengkap")).toHaveValue(application.fullName);
    await expect(hire.getByLabel("Email")).toHaveValue(application.email);
    await hire.getByRole("button", { name: "Kirim undangan" }).click();
    await expect(page.getByText(`Undangan terkirim ke ${application.email}.`)).toBeVisible();

    await expect
      .poll(async () => {
        const { data } = await supabase
          .from("job_applications")
          .select("status, hired_user_id")
          .eq("id", application.id)
          .single();
        return data?.status === "diterima" && data.hired_user_id !== null;
      })
      .toBe(true);
    const { data: hired } = await supabase
      .from("job_applications")
      .select("hired_user_id")
      .eq("id", application.id)
      .single();
    const { data: profile } = await supabase
      .from("employee_profiles")
      .select("employment_status, joined_on, ends_on")
      .eq("user_id", hired?.hired_user_id ?? "")
      .single();
    expect(profile).toEqual({
      employment_status: "kontrak",
      joined_on: jakartaDate(14),
      ends_on: jakartaDate(380),
    });
    const { count } = await supabase
      .from("job_application_events")
      .select("id", { count: "exact", head: true })
      .eq("application_id", application.id);
    expect(count).toBe(4);
  });

  test("lamaran ditolak dengan alasan dan email pemberitahuan", async ({ page }) => {
    const application = await seedApplication();
    await page.goto("/portal/rekrutmen");
    const detail = await openCard(page, application.fullName);
    await detail.getByRole("button", { name: "Pindah tahap" }).click();
    const form = page.getByRole("form", { name: `Pindah tahap ${application.fullName}` });
    await choose(page, form, "Tahap baru", "Ditolak");
    await form.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(form.getByText("Tulis alasan penolakan.")).toBeVisible();
    await form.getByLabel("Alasan penolakan").fill("Pengalaman belum sesuai");
    await form.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(page.getByText("Tahap lamaran diubah. Email terkirim ke pelamar.")).toBeVisible();
    await waitForEmail(application.email, `Hasil lamaran ${application.careerTitle}`);

    const { data } = await adminClient()
      .from("job_application_events")
      .select("to_status, note, emailed")
      .eq("application_id", application.id)
      .single();
    expect(data).toEqual({ to_status: "ditolak", note: "Pengalaman belum sesuai", emailed: true });

    await stage(page, "Ditolak");
    await expect(page.getByRole("listitem", { name: application.fullName })).toBeVisible();
  });
});

test.describe("Rekrutmen (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka rekrutmen dan CV", async ({ page, consoleErrors }) => {
    const application = await seedApplication();
    await page.goto("/portal/rekrutmen");
    await expectNotFound(page, consoleErrors);
    const response = await page.request.get(`/portal/rekrutmen/cv?lamaran=${application.id}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(404);
    await page.goto("/portal/wawancara");
    await expect(page.getByRole("heading", { level: 1, name: "Wawancara saya" })).toBeVisible();
    await expect(page.getByText("Belum ada jadwal wawancara.")).toBeVisible();
  });
});
