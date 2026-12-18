import { randomUUID } from "node:crypto";
import type { Browser, Download, Locator, Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

test.describe.configure({ mode: "serial" });

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await adminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  return data?.full_name ?? "";
}

async function openCycle() {
  const { data, error } = await adminClient()
    .from("performance_cycles")
    .select("id, name, goal_weight")
    .eq("status", "berjalan")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function enroll(cycleId: string, userId: string, appraiserId: string | null) {
  const admin = adminClient();
  const { data: review, error } = await admin
    .from("performance_reviews")
    .insert({
      cycle_id: cycleId,
      user_id: userId,
      appraiser_id: appraiserId,
      position_title: "Marketing",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const { data: template } = await admin
    .from("competency_templates")
    .select("items")
    .is("position_id", null)
    .single();
  const items = (template?.items ?? []) as unknown as { name: string; description: string }[];
  const { error: itemError } = await admin.from("performance_items").insert(
    items.map((item, index) => ({
      review_id: review.id,
      kind: "kompetensi" as const,
      title: item.name,
      description: item.description,
      sort: index + 1,
    })),
  );
  if (itemError) throw new Error(itemError.message);
  return { id: review.id, competencies: items.length };
}

async function reviewOf(id: string) {
  const { data, error } = await adminClient()
    .from("performance_reviews")
    .select(
      "status, goal_score, competency_score, final_score, grade, self_comment, manager_comment, acknowledged_at, employee_comment, finalized_by",
    )
    .eq("id", id)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

async function openDetail(page: Page, label: string, dialog: string): Promise<Locator> {
  await page.getByRole("listitem", { name: label }).getByRole("button").first().click();
  const detail = page.getByRole("dialog", { name: dialog });
  await expect(detail).toBeVisible();
  return detail;
}

async function scoreAll(form: Locator, score: string, except?: { title: string; score: string }) {
  const groups = form.getByRole("radiogroup");
  const count = await groups.count();
  for (let index = 0; index < count; index += 1) {
    const group = groups.nth(index);
    const label = (await group.getAttribute("aria-label")) ?? "";
    const value = except && label === `Nilai ${except.title}` ? except.score : score;
    await group.getByRole("radio", { name: new RegExp(`^${value},`) }).click();
  }
}

async function notified(userId: string, kind: string) {
  await expect
    .poll(async () => {
      const { data } = await adminClient()
        .from("notifications")
        .select("href")
        .eq("user_id", userId)
        .eq("kind", kind as "penilaian_diri")
        .limit(1)
        .maybeSingle();
      return data?.href ?? null;
    })
    .toBe("/portal/penilaian");
}

async function workbookOf(file: Download): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await file.path());
  return workbook;
}

test.describe("Penilaian kinerja", () => {
  test("HR membuka periode semester dengan validasi tanggal", async ({ browser }) => {
    const hr = await createPortalUser({ role: "hr_manager", prefix: "hr-penilaian" });
    const page = await login(browser, hr);
    await page.goto("/portal/penilaian");
    await expect(page.getByRole("heading", { level: 1, name: "Penilaian kinerja" })).toBeVisible();
    if (!(await openCycle())) {
      await expect(page.getByText("Belum ada periode berjalan")).toBeVisible();
      await page.getByRole("button", { name: "Buka periode" }).click();
      const form = page.getByRole("dialog", { name: "Buka periode penilaian" });
      await expect(form.getByLabel("Nama periode")).toHaveValue(/^Semester [12] \d{4}$/);
      const end = await form.getByLabel("Akhir periode").inputValue();
      await form.getByLabel("Tenggat penilaian atasan").fill(end);
      await expectNoA11yViolations(page);
      await form.getByRole("button", { name: "Buka periode" }).click();
      await expect(
        form.getByText("Tenggat atasan tidak boleh sebelum tenggat penilaian diri."),
      ).toBeVisible();
      const selfDue = await form.getByLabel("Tenggat penilaian diri").inputValue();
      await form.getByLabel("Tenggat penilaian atasan").fill(selfDue);
      await form.getByRole("button", { name: "Buka periode" }).click();
      await expect(page.getByText("Periode penilaian dibuka.")).toBeVisible();
      const cycle = await openCycle();
      expect(cycle?.name).toMatch(/^Semester [12] \d{4}$/);
      const { count } = await adminClient()
        .from("performance_reviews")
        .select("id", { count: "exact", head: true })
        .eq("cycle_id", cycle?.id ?? "")
        .eq("user_id", hr.id);
      expect(count).toBe(1);
    }
    const cycle = await openCycle();
    await expect(page.getByRole("region", { name: "Periode berjalan" })).toContainText(
      cycle?.name ?? "",
    );
    await expect(page.getByRole("button", { name: "Buka periode" })).toHaveCount(0);
    await expectResponsive(page);
    await page.getByRole("button", { name: "Tutup periode" }).click();
    await page
      .getByRole("dialog", { name: /^Tutup / })
      .getByRole("button", { name: "Tutup periode" })
      .click();
    await expect(page.getByRole("dialog", { name: /^Tutup / }).getByRole("alert")).toHaveText(
      /^Masih ada \d+ penilaian yang belum selesai\.$/,
    );
    expect((await openCycle())?.id).toBe(cycle?.id);
    await page.context().close();
  });

  test("sasaran, penilaian diri, nilai atasan, kunci HR, lalu karyawan menyetujui hasil", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const cycle = await openCycle();
    expect(cycle).not.toBeNull();
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-nilai-${stamp}` });
    const boss = await createPortalUser({ role: "marketing_manager", prefix: `atasan-${stamp}` });
    const employee = await createPortalUser({ role: "marketing", prefix: `dinilai-${stamp}` });
    const name = await nameOf(employee.id);
    const cycleName = cycle?.name ?? "";
    const review = await enroll(cycle?.id ?? "", employee.id, boss.id);
    const label = `Penilaian ${name} ${cycleName}`;

    const bossPage = await login(browser, boss);
    await bossPage.goto("/portal/penilaian");
    await bossPage.getByRole("button", { name: "Tim saya" }).click();
    let detail = await openDetail(bossPage, label, `Penilaian ${name}`);
    await detail.getByRole("button", { name: "Susun sasaran" }).click();
    const goals = bossPage.getByRole("dialog", { name: `Sasaran kerja ${name}` });
    await goals.getByLabel("Sasaran 1", { exact: true }).fill("Booking unit");
    await goals.getByLabel("Target 1 (opsional)").fill("6 unit");
    await goals.getByLabel("Bobot 1").fill("60");
    await goals.getByRole("button", { name: "Tambah sasaran" }).click();
    await goals.getByLabel("Sasaran 2", { exact: true }).fill("Survei lokasi");
    await goals.getByLabel("Bobot 2").fill("10");
    await expect(goals.getByRole("status")).toHaveText("Total bobot 70%");
    await goals.getByRole("button", { name: "Simpan sasaran" }).click();
    await expect(goals.getByText("Total bobot harus 100 persen (sekarang 70).")).toBeVisible();
    await goals.getByLabel("Bobot 2").fill("40");
    await expectNoA11yViolations(bossPage);
    await goals.getByRole("button", { name: "Simpan sasaran" }).click();
    await expect(bossPage.getByText("Sasaran disimpan.")).toBeVisible();
    const { data: saved } = await adminClient()
      .from("performance_items")
      .select("title, description, weight")
      .eq("review_id", review.id)
      .eq("kind", "sasaran")
      .order("sort");
    expect(saved).toEqual([
      { title: "Booking unit", description: "6 unit", weight: 60 },
      { title: "Survei lokasi", description: null, weight: 40 },
    ]);

    await detail.getByRole("button", { name: "Kirim sasaran" }).click();
    await bossPage
      .getByRole("dialog", { name: "Kirim sasaran?" })
      .getByRole("button", { name: "Kirim" })
      .click();
    await expect(bossPage.getByText("Sasaran dikirim ke karyawan.")).toBeVisible();
    expect((await reviewOf(review.id)).status).toBe("penilaian_diri");
    await notified(employee.id, "penilaian_diri");

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/penilaian");
    detail = await openDetail(employeePage, label, `Penilaian ${name}`);
    await expect(detail.getByRole("list", { name: "Sasaran kerja" })).toContainText("Booking unit");
    await detail.getByRole("button", { name: "Isi penilaian diri" }).click();
    const self = employeePage.getByRole("dialog", { name: "Penilaian diri" });
    await self.getByRole("button", { name: "Kirim penilaian" }).click();
    await expect(self.getByText("Pilih nilai.").first()).toBeVisible();
    await scoreAll(self, "5");
    await self.getByLabel("Komentar (opsional)").fill("Target booking tercapai.");
    await expectNoA11yViolations(employeePage);
    await self.getByRole("button", { name: "Kirim penilaian" }).click();
    await expect(employeePage.getByText("Penilaian diri dikirim ke atasan.")).toBeVisible();
    expect(await reviewOf(review.id)).toMatchObject({
      status: "penilaian_atasan",
      self_comment: "Target booking tercapai.",
    });
    await notified(boss.id, "penilaian_atasan");

    await bossPage.reload();
    await bossPage.getByRole("button", { name: "Tim saya" }).click();
    detail = await openDetail(bossPage, label, `Penilaian ${name}`);
    await detail.getByRole("button", { name: "Beri nilai" }).click();
    const scoring = bossPage.getByRole("dialog", { name: `Nilai ${name}` });
    await expect(scoring.getByText("Diri 5").first()).toBeVisible();
    await scoreAll(scoring, "4", { title: "Survei lokasi", score: "5" });
    const weight = cycle?.goal_weight ?? 60;
    const expected = Math.round(((4.4 * weight + 4 * (100 - weight)) / 100) * 100) / 100;
    const shown = expected.toLocaleString("id-ID", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    await expect(scoring.getByRole("status")).toContainText(`Nilai akhir ${shown}, predikat B`);
    await scoring.getByRole("button", { name: "Kirim nilai" }).click();
    await expect(scoring.getByText("Tulis catatan atasan minimal 5 karakter.")).toBeVisible();
    await scoring.getByLabel("Catatan atasan").fill("Kinerja baik, tingkatkan follow up.");
    await scoring.getByRole("button", { name: "Kirim nilai" }).click();
    await expect(bossPage.getByText("Nilai dikirim ke HR.")).toBeVisible();
    expect(await reviewOf(review.id)).toMatchObject({
      status: "peninjauan_hr",
      goal_score: 4.4,
      competency_score: 4,
      final_score: expected,
      grade: "B",
    });
    await bossPage.context().close();

    await employeePage.reload();
    detail = await openDetail(employeePage, label, `Penilaian ${name}`);
    await expect(detail.getByRole("region", { name: "Hasil penilaian" })).toHaveCount(0);
    await expect(detail.getByText("Atasan 4")).toHaveCount(0);

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/penilaian");
    await hrPage.getByRole("button", { name: "Semua karyawan" }).click();
    await hrPage.getByLabel("Cari nama atau NIP").fill(name);
    detail = await openDetail(hrPage, label, `Penilaian ${name}`);
    await expect(detail.getByRole("region", { name: "Hasil penilaian" })).toContainText(shown);
    await expectNoA11yViolations(hrPage);
    await detail.getByRole("button", { name: "Kunci hasil" }).click();
    await hrPage
      .getByRole("dialog", { name: "Kunci hasil penilaian?" })
      .getByRole("button", { name: "Kunci hasil" })
      .click();
    await expect(hrPage.getByText("Hasil penilaian dikunci.")).toBeVisible();
    expect(await reviewOf(review.id)).toMatchObject({ status: "selesai", finalized_by: hr.id });
    await notified(employee.id, "penilaian_selesai");
    await detail.getByRole("button", { name: "Tutup", exact: true }).click();
    await expect(detail).toHaveCount(0);

    await hrPage.getByLabel("Cari nama atau NIP").fill("");
    const pending = hrPage.waitForEvent("download");
    await hrPage.getByRole("button", { name: "Unduh Excel" }).click();
    const workbook = await workbookOf(await pending);
    const sheet = workbook.getWorksheet("Rekap");
    expect(sheet?.getRow(5).getCell(8).value).toBe("Nilai akhir");
    let found = false;
    sheet?.eachRow((row) => {
      if (row.getCell(1).value === name) {
        found = true;
        expect(row.getCell(8).value).toBe(expected);
        expect(row.getCell(8).numFmt).toBe("0.00");
        expect(row.getCell(9).value).toBe("B (Baik)");
      }
    });
    expect(found).toBe(true);
    const { data: logs } = await adminClient()
      .from("audit_log")
      .select("new_data")
      .eq("table_name", "ekspor")
      .eq("row_id", "penilaian_kinerja")
      .eq("actor_id", hr.id);
    expect(logs?.length).toBe(1);
    await hrPage.context().close();

    await employeePage.reload();
    detail = await openDetail(employeePage, label, `Penilaian ${name}`);
    await expect(detail.getByRole("region", { name: "Hasil penilaian" })).toContainText(shown);
    await expect(detail.getByText("Kinerja baik, tingkatkan follow up.")).toBeVisible();
    const file = employeePage.waitForEvent("download");
    await detail.getByRole("button", { name: "Unduh hasil" }).click();
    expect((await file).suggestedFilename()).toMatch(/^penilaian-.+\.pdf$/);
    await detail.getByRole("button", { name: "Setujui hasil" }).click();
    const accept = employeePage.getByRole("dialog", { name: "Setujui hasil penilaian?" });
    await accept.getByLabel("Tanggapan (opsional)").fill("Terima kasih atas masukannya.");
    await accept.getByRole("button", { name: "Setujui" }).click();
    await expect(employeePage.getByText("Hasil penilaian disetujui.")).toBeVisible();
    const final = await reviewOf(review.id);
    expect(final.employee_comment).toBe("Terima kasih atas masukannya.");
    expect(final.acknowledged_at).not.toBeNull();
    await employeePage.context().close();
  });

  test("owner mengatur bobot nilai dan template kompetensi per jabatan", async ({ browser }) => {
    test.setTimeout(90_000);
    const admin = adminClient();
    const stamp = randomUUID().slice(0, 6);
    const { data: root } = await admin
      .from("positions")
      .select("id, department_id")
      .eq("code", "direktur_utama")
      .single();
    const title = `Jabatan Uji ${stamp}`;
    const { data: position, error } = await admin
      .from("positions")
      .insert({
        code: `uji_nilai_${stamp}`,
        title,
        department_id: root?.department_id ?? "",
        parent_id: root?.id ?? null,
        level: 6,
        default_role: "marketing",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { data: before } = await admin
      .from("performance_settings")
      .select("goal_weight")
      .single();
    const owner = await createPortalUser({ role: "owner", prefix: `owner-nilai-${stamp}` });
    const page = await login(browser, owner);
    try {
      await page.goto("/portal/penilaian");
      await page.getByRole("button", { name: "Bobot nilai", exact: true }).click();
      const weight = page.getByRole("dialog", { name: "Bobot nilai akhir" });
      await weight.getByLabel("Bobot sasaran kerja").fill("70");
      await expect(weight.getByRole("status")).toHaveText("Bobot kompetensi 30%");
      await weight.getByRole("button", { name: "Simpan bobot" }).click();
      await expect(page.getByText("Bobot nilai disimpan.")).toBeVisible();
      await expect(page.getByText("Bobot nilai disimpan.")).toBeHidden();
      const { data: after } = await admin
        .from("performance_settings")
        .select("goal_weight")
        .single();
      expect(after?.goal_weight).toBe(70);

      await page.getByRole("button", { name: "Template kompetensi", exact: true }).click();
      const form = page.getByRole("dialog", { name: "Template kompetensi" });
      await form.getByRole("combobox", { name: "Jabatan", exact: true }).click();
      await page.getByRole("option", { name: title }).click();
      await expect(
        form.getByText("Jabatan ini memakai template bawaan.", { exact: false }),
      ).toBeVisible();
      await form.getByRole("button", { name: "Tambah kompetensi" }).click();
      const last = form.getByRole("listitem").last();
      await last.getByRole("textbox").first().fill("Ab");
      await form.getByRole("button", { name: "Simpan template" }).click();
      await expect(form.getByText("Tulis nama kompetensi minimal 3 karakter.")).toBeVisible();
      await last.getByRole("textbox").first().fill("Penguasaan produk");
      await expectNoA11yViolations(page);
      await form.getByRole("button", { name: "Simpan template" }).click();
      await expect(page.getByText("Template kompetensi disimpan.")).toBeVisible();
      const { data: template } = await admin
        .from("competency_templates")
        .select("items")
        .eq("position_id", position.id)
        .single();
      const items = (template?.items ?? []) as unknown as { name: string }[];
      expect(items.at(-1)?.name).toBe("Penguasaan produk");
      expect(items.length).toBe(7);

      await page.getByRole("button", { name: "Template kompetensi", exact: true }).click();
      await form.getByRole("combobox", { name: "Jabatan", exact: true }).click();
      await page.getByRole("option", { name: `${title}, template sendiri` }).click();
      await form.getByRole("button", { name: "Pakai template bawaan" }).click();
      await expect(
        page.getByText("Template jabatan dihapus. Jabatan ini memakai template bawaan."),
      ).toBeVisible();
      const { count } = await admin
        .from("competency_templates")
        .select("id", { count: "exact", head: true })
        .eq("position_id", position.id);
      expect(count).toBe(0);
    } finally {
      await admin
        .from("performance_settings")
        .update({ goal_weight: before?.goal_weight ?? 60 })
        .eq("id", true);
      await admin
        .from("positions")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", position.id);
      await page.context().close();
    }
  });

  test("keuangan hanya melihat penilaiannya sendiri tanpa pengaturan", async ({ browser }) => {
    const finance = await createPortalUser({ role: "finance", prefix: "keuangan-nilai" });
    const page = await login(browser, finance);
    await page.goto("/portal/penilaian");
    await expect(page.getByRole("heading", { level: 1, name: "Penilaian kinerja" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Buka periode" })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Template kompetensi", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Semua karyawan" })).toHaveCount(0);
    await expect(page.getByText("Tidak ada penilaian.")).toBeVisible();
    await expectNoA11yViolations(page);
    await page.context().close();
  });
});

test.describe("Penilaian kinerja (akses)", () => {
  test.use({ storageState: storageStateFor("admin"), allowedConsoleErrors: [/status of 404/] });

  test("akun admin tidak bisa membuka penilaian", async ({ page, consoleErrors }) => {
    await page.goto("/portal/penilaian");
    await expectNotFound(page, consoleErrors);
  });
});
