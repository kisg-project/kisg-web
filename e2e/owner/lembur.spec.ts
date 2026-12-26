import { randomUUID } from "node:crypto";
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

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function officeHours(userId: string) {
  const { error } = await adminClient()
    .from("work_schedules")
    .insert({
      scope: "karyawan",
      user_id: userId,
      start_time: "08:00",
      end_time: "17:00",
      workdays: [1, 2, 3, 4, 5, 6, 7],
      late_tolerance_min: 0,
    });
  if (error) throw new Error(error.message);
}

async function overtimeOf(userId: string, reason: string) {
  const { data, error } = await adminClient()
    .from("overtime_requests")
    .select("id, number, status, minutes, day_kind, requested_by, cancel_note")
    .eq("user_id", userId)
    .eq("reason", reason)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function notified(userId: string, kind: "lembur_diputuskan" | "lembur_diajukan") {
  const { count } = await adminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind);
  return count ?? 0;
}

async function openOvertime(page: Page, number: string): Promise<Locator> {
  const detail = page.getByRole("dialog", { name: `Lembur ${number}`, exact: true });
  const open = await detail
    .waitFor({ state: "visible", timeout: 3_000 })
    .then(() => true)
    .catch(() => false);
  if (open) return detail;
  await page
    .getByRole("listitem", { name: `Lembur ${number}` })
    .getByRole("button")
    .first()
    .click();
  await expect(detail).toBeVisible();
  return detail;
}

async function approve(page: Page, number: string, reason: string) {
  const card = page.getByRole("listitem", { name: `Lembur ${number}` });
  await expect(card.getByText(`Pekerjaan: ${reason}`)).toBeVisible();
  await card.getByRole("button", { name: "Setujui" }).click();
  await page
    .getByRole("dialog", { name: "Setujui pengajuan" })
    .getByRole("button", { name: "Setujui" })
    .click();
  await page
    .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
    .getByRole("button", { name: "Ambil foto (mode uji)" })
    .click();
  await toastDone(page, "Pengajuan disetujui.");
}

test.describe("Lembur", () => {
  test("karyawan dan HR mengajukan lembur, Direktur Utama menyetujui, realisasi dari absensi, lalu dibatalkan", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-lembur-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `pengaju-lembur-${stamp}`,
    });
    await officeHours(employee.id);
    const ownReason = `Pengecoran lantai dua blok A ${stamp}`;
    const hrReason = `Perbaikan pompa air gudang ${stamp}`;

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/lembur");
    await expect(employeePage.getByRole("heading", { level: 1, name: "Lembur" })).toBeVisible();
    await expect(employeePage.getByText("Belum ada pengajuan lembur.")).toBeVisible();
    await expect(employeePage.getByRole("button", { name: "Lembur untuk karyawan" })).toHaveCount(
      0,
    );
    await expect(employeePage.getByRole("button", { name: "Rekap bulan ini" })).toHaveCount(0);
    await expectNoA11yViolations(employeePage);
    await employeePage.getByRole("button", { name: "Ajukan lembur" }).click();
    const form = employeePage.getByRole("dialog", { name: "Ajukan lembur" });
    await form.getByRole("button", { name: "Ajukan" }).click();
    await expect(form.getByText("Isi jam mulai.")).toBeVisible();
    await expect(form.getByText("Tulis pekerjaan lembur minimal 5 karakter.")).toBeVisible();
    await form.getByLabel("Tanggal lembur").fill(wibDate(1));
    await form.getByLabel("Jam mulai").fill("16:00");
    await form.getByLabel("Jam selesai").fill("18:00");
    await form.getByLabel("Pekerjaan lembur").fill(ownReason);
    await form.getByRole("button", { name: "Ajukan" }).click();
    await expect(
      form.getByText("Jam lembur tidak boleh di dalam jam kerja (08.00 sampai 17.00)."),
    ).toBeVisible();
    await form.getByLabel("Jam mulai").fill("19:00");
    await form.getByLabel("Jam selesai").fill("21:00");
    await expect(form.getByRole("status")).toHaveText("Lembur 2 jam.");
    await expectNoA11yViolations(employeePage);
    await form.getByRole("button", { name: "Ajukan" }).click();
    await toastDone(employeePage, "Pengajuan lembur terkirim.");
    const own = await overtimeOf(employee.id, ownReason);
    expect(own).toMatchObject({
      status: "menunggu",
      minutes: 120,
      day_kind: "hari_kerja",
      requested_by: employee.id,
    });
    const ownNumber = own?.number ?? "";
    expect(ownNumber).toMatch(/^LBR-\d{4}-\d{4,}$/);
    await expect(employeePage.getByRole("listitem", { name: `Lembur ${ownNumber}` })).toBeVisible();
    await expect(
      employeePage.getByRole("group", { name: "Lembur saya" }).getByText("1", { exact: true }),
    ).toBeVisible();
    await expectResponsive(employeePage);

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/lembur");
    await hrPage.getByRole("button", { name: "Lembur untuk karyawan" }).click();
    const team = hrPage.getByRole("dialog", { name: "Lembur untuk karyawan" });
    await team.getByRole("button", { name: "Ajukan" }).click();
    await expect(team.getByText("Pilih karyawan.")).toBeVisible();
    await team.getByRole("combobox", { name: "Karyawan", exact: true }).click();
    await hrPage.getByRole("option", { name: new RegExp(employee.fullName) }).click();
    await team.getByLabel("Tanggal lembur").fill(wibDate(0));
    await team.getByLabel("Jam mulai").fill("22:00");
    await team.getByLabel("Jam selesai").fill("23:30");
    await expect(team.getByRole("status")).toHaveText("Lembur 1 jam 30 menit.");
    await team.getByLabel("Pekerjaan lembur").fill(hrReason);
    await expectNoA11yViolations(hrPage);
    await team.getByRole("button", { name: "Ajukan" }).click();
    await toastDone(hrPage, "Lembur diajukan untuk karyawan.");
    const filed = await overtimeOf(employee.id, hrReason);
    expect(filed).toMatchObject({ status: "menunggu", minutes: 90, requested_by: hr.id });
    const filedNumber = filed?.number ?? "";
    await expect.poll(() => notified(employee.id, "lembur_diajukan")).toBeGreaterThan(0);

    const owner = await createPortalUser({ role: "owner", prefix: `owner-lembur-${stamp}` });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    await expect(ownerPage.getByRole("listitem", { name: `Lembur ${ownNumber}` })).toBeVisible();
    await expectNoA11yViolations(ownerPage);
    await approve(ownerPage, ownNumber, ownReason);
    await approve(ownerPage, filedNumber, hrReason);
    await ownerPage.context().close();
    await expect
      .poll(async () => (await overtimeOf(employee.id, ownReason))?.status)
      .toBe("disetujui");
    await expect
      .poll(async () => (await overtimeOf(employee.id, hrReason))?.status)
      .toBe("disetujui");
    await expect.poll(() => notified(employee.id, "lembur_diputuskan")).toBeGreaterThan(1);

    await employeePage.goto("/portal/absensi");
    await expect(
      employeePage.getByRole("link", {
        name: "Lembur hari ini 22.00 WIB sampai 23.30 WIB. Clock out setelah lembur selesai.",
      }),
    ).toBeVisible();
    await expectNoA11yViolations(employeePage);

    const today = wibDate(0);
    const { error } = await adminClient()
      .from("attendance_records")
      .insert({
        user_id: employee.id,
        work_date: today,
        clock_in_at: `${today}T08:00:00+07:00`,
        clock_in_lat: -6.2,
        clock_in_lng: 107,
        clock_in_photo_path: `${employee.id}/uji.webp`,
        clock_out_at: `${today}T22:50:00+07:00`,
      });
    if (error) throw new Error(error.message);
    const reports = await adminClient()
      .from("work_reports")
      .insert([
        {
          user_id: employee.id,
          work_date: today,
          kind: "rencana",
          content: "Pengecoran lantai dua.",
        },
        {
          user_id: employee.id,
          work_date: today,
          kind: "hasil",
          content: "Pengecoran lantai dua selesai.",
        },
      ]);
    if (reports.error) throw new Error(reports.error.message);
    await employeePage.goto(`/portal/lembur?lembur=${filed?.id ?? ""}`);
    const filedDetail = await openOvertime(employeePage, filedNumber);
    await expect(filedDetail.getByText("50 menit dari absensi")).toBeVisible();
    await expect(filedDetail.getByText("30 menit, setara 0,75 jam")).toBeVisible();
    await expect(filedDetail.getByText(hr.fullName)).toBeVisible();
    const notStarted = Date.parse(`${today}T22:00:00+07:00`) > Date.now();
    await expect(filedDetail.getByRole("button", { name: "Batalkan" })).toHaveCount(
      notStarted ? 1 : 0,
    );
    await expectNoA11yViolations(employeePage);
    await employeePage.keyboard.press("Escape");

    await employeePage.goto(`/portal/lembur?lembur=${own?.id ?? ""}`);
    const ownDetail = await openOvertime(employeePage, ownNumber);
    await ownDetail.getByRole("button", { name: "Batalkan" }).click();
    const confirm = employeePage.getByRole("alertdialog", { name: `Batalkan ${ownNumber}?` });
    await expect(confirm.getByText("Lembur batal dan tidak dihitung di gaji.")).toBeVisible();
    await confirm.getByRole("button", { name: "Ya, batalkan" }).click();
    await toastDone(employeePage, "Pengajuan lembur dibatalkan.");
    await expect
      .poll(async () => (await overtimeOf(employee.id, ownReason))?.status)
      .toBe("dibatalkan");

    await hrPage.goto(`/portal/lembur?lembur=${filed?.id ?? ""}`);
    const hrDetail = await openOvertime(hrPage, filedNumber);
    await hrDetail.getByRole("button", { name: "Batalkan" }).click();
    const cancel = hrPage.getByRole("dialog", { name: `Batalkan ${filedNumber}` });
    await cancel.getByRole("button", { name: "Batalkan lembur" }).click();
    await expect(cancel.getByText("Tulis alasan pembatalan minimal 5 karakter.")).toBeVisible();
    await cancel.getByLabel("Alasan pembatalan").fill("Pompa sudah diganti vendor");
    await expectNoA11yViolations(hrPage);
    await cancel.getByRole("button", { name: "Batalkan lembur" }).click();
    await toastDone(hrPage, "Pengajuan lembur dibatalkan.");
    await expect
      .poll(async () => overtimeOf(employee.id, hrReason))
      .toMatchObject({ status: "dibatalkan", cancel_note: "Pompa sudah diganti vendor" });
    await expect.poll(() => notified(employee.id, "lembur_diputuskan")).toBeGreaterThan(2);
    await expectResponsive(hrPage);
  });

  test("manajer HR mengubah batas lembur hari kerja", async ({ browser }) => {
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-aturan-lembur-${stamp}` });
    const page = await login(browser, hr);
    try {
      await page.goto("/portal/lembur");
      await page.getByRole("button", { name: "Aturan", exact: true }).click();
      const rules = page.getByRole("region", { name: "Aturan lembur" });
      await expect(rules.getByText("Jam pertama 1,5 kali, jam berikutnya 2 kali")).toBeVisible();
      await expectNoA11yViolations(page);
      await rules.getByRole("button", { name: "Aturan lembur" }).click();
      const dialog = page.getByRole("dialog", { name: "Aturan lembur" });
      await dialog.getByLabel("Paling lama di hari kerja (jam)").fill("13");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await expect(
        dialog.getByText("Batas lembur hari kerja 30 menit sampai 12 jam."),
      ).toBeVisible();
      await dialog.getByLabel("Paling lama di hari kerja (jam)").fill("5");
      await expectNoA11yViolations(page);
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Aturan lembur disimpan.");
      await expect(rules.getByText("Paling lama 5 jam sehari")).toBeVisible();
      const { data } = await adminClient()
        .from("overtime_settings")
        .select("workday_max_minutes, updated_by")
        .single();
      expect(data).toEqual({ workday_max_minutes: 300, updated_by: hr.id });
    } finally {
      await adminClient()
        .from("overtime_settings")
        .update({ workday_max_minutes: 240 })
        .eq("id", true);
    }
  });

  test("marketing hanya melihat lembur sendiri tanpa aturan yang bisa diubah", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    await page.goto("/portal/lembur");
    await expect(page.getByRole("heading", { level: 1, name: "Lembur" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ajukan lembur" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Lembur untuk karyawan" })).toHaveCount(0);
    await page.getByRole("button", { name: "Aturan", exact: true }).click();
    await expect(page.getByRole("region", { name: "Aturan lembur" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aturan lembur" })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await context.close();
  });
});
