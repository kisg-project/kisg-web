import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function seedLead(ownerId: string, fullName: string, stage: "baru" | "sudah_survei") {
  const { error } = await adminClient()
    .from("leads")
    .insert({
      full_name: fullName,
      phone: `+62812${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: ownerId,
      stage,
      tags: stage === "baru" ? [] : ["kpr"],
    });
  if (error) throw new Error(error.message);
}

async function download(page: Page, label: "Unduh Excel" | "Unduh PDF"): Promise<Download> {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: label }).click();
  return pending;
}

async function workbookOf(file: Download): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await file.path());
  return workbook;
}

async function pdfText(file: Download): Promise<string> {
  return (await readFile(await file.path())).toString("latin1");
}

async function exportLogs(actorId: string, report: string) {
  const { data } = await adminClient()
    .from("audit_log")
    .select("new_data")
    .eq("table_name", "ekspor")
    .eq("row_id", report)
    .eq("actor_id", actorId);
  return data ?? [];
}

test.describe("Ekspor CRM", () => {
  test("marketing mengunduh daftar lead miliknya sesuai filter dalam Excel dan PDF", async ({
    browser,
    clientIp,
  }) => {
    test.setTimeout(90_000);
    const stamp = randomUUID().slice(0, 6);
    const marketing = await createPortalUser({ role: "marketing" });
    const other = await createPortalUser({ role: "marketing" });
    const surveyed = `Ekspor Survei ${stamp}`;
    const fresh = `Ekspor Baru ${stamp}`;
    const foreign = `Ekspor Lain ${stamp}`;
    await seedLead(marketing.id, surveyed, "sudah_survei");
    await seedLead(marketing.id, fresh, "baru");
    await seedLead(other.id, foreign, "baru");

    const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": clientIp } });
    const page = await context.newPage();
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto("/portal/crm");
    await page.getByLabel("Cari lead").fill(stamp);
    await expect(page.getByText("2 lead", { exact: true })).toBeVisible();
    await expectNoA11yViolations(page);

    const excel = await download(page, "Unduh Excel");
    expect(excel.suggestedFilename()).toMatch(/^lead-crm-saya-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await expect(page.getByText("File Excel diunduh.")).toBeVisible();
    const workbook = await workbookOf(excel);
    const sheet = workbook.getWorksheet("Lead");
    if (!sheet) throw new Error("Sheet Lead tidak ada.");
    expect(sheet.getCell("A1").text).toContain("Daftar lead");
    expect(sheet.getCell("A2").text).toContain(`cari "${stamp}"`);
    expect(sheet.getCell("A3").text).toContain("WIB");
    const header = sheet.getRow(5).values as unknown[];
    expect(header.slice(1, 6)).toEqual(["Nama", "Nomor HP", "Proyek", "Sumber", "Tahap"]);
    expect(sheet.getRow(5).getCell(1).font.bold).toBe(true);
    expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 5 });
    expect(sheet.autoFilter).toBeTruthy();
    expect(sheet.rowCount).toBe(7);
    const names = [sheet.getCell("A6").value, sheet.getCell("A7").value];
    expect(names.sort()).toEqual([fresh, surveyed].sort());
    expect(names).not.toContain(foreign);
    expect(sheet.getCell("H6").value).toBeInstanceOf(Date);
    expect(sheet.getCell("H6").numFmt).toBe("dd/mm/yyyy hh:mm");
    expect(sheet.getCell("E6").alignment.horizontal).toBe("center");

    await page.getByLabel("Filter tahap").click();
    await page.getByRole("option", { name: "Sudah survei" }).click();
    await expect(page.getByText("1 lead", { exact: true })).toBeVisible();
    const pdf = await download(page, "Unduh PDF");
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    const content = await pdfText(pdf);
    expect(content.startsWith("%PDF")).toBe(true);
    expect(content).toContain("PT Kreatif Inovatif Sejahtera Group");
    expect(content).toContain("Daftar lead");
    expect(content).toContain("tahap Sudah survei");
    expect(content).toContain("Halaman 1 dari 1");
    expect(content).toContain(surveyed);
    expect(content).not.toContain(fresh);

    await expect.poll(async () => (await exportLogs(marketing.id, "lead_crm")).length).toBe(2);
    const formats = (await exportLogs(marketing.id, "lead_crm")).map(
      (row) => (row.new_data as { format?: string; rows?: number } | null) ?? {},
    );
    expect(formats.map((row) => row.format).sort()).toEqual(["pdf", "xlsx"]);
    expect(formats.map((row) => row.rows).sort()).toEqual([1, 2]);
    await context.close();
  });

  test("laporan CRM: owner mendapat semua bagian, keuangan hanya penjualan", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/laporan");
    await expect(owner.getByRole("heading", { level: 1, name: "Laporan CRM" })).toBeVisible();
    const excel = await download(owner, "Unduh Excel");
    expect(excel.suggestedFilename()).toMatch(/^laporan-crm-.+-semua-proyek\.xlsx$/);
    const workbook = await workbookOf(excel);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Ringkasan",
      "Funnel",
      "Sumber",
      "Waktu respons",
      "Marketing",
      "Kecepatan terjual",
      "Alasan batal",
      "Kampanye",
      "Landing page",
      "Penjualan",
    ]);
    const summary = workbook.getWorksheet("Ringkasan");
    expect(summary?.getRow(5).getCell(1).value).toBe("Lead masuk");
    expect(typeof summary?.getCell("A6").value).toBe("number");
    expect(summary?.getCell("A6").numFmt).toBe("#,##0");
    expect(summary?.getCell("A6").alignment.horizontal).toBe("right");
    const sales = workbook.getWorksheet("Penjualan");
    expect(sales?.getRow(5).getCell(9).value).toBe("Harga");
    expect(workbook.getWorksheet("Landing page")?.getRow(5).getCell(4).value).toBe("Pengunjung");
    const pdf = await download(owner, "Unduh PDF");
    const content = await pdfText(pdf);
    expect(content).toContain("Laporan CRM");
    expect(content).toContain("Funnel per tahap");
    expect(content).toMatch(/Halaman 1 dari \d+/);
    await ownerContext.close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/laporan");
    const financeExcel = await workbookOf(await download(finance, "Unduh Excel"));
    expect(financeExcel.worksheets.map((sheet) => sheet.name)).toEqual(["Penjualan"]);
    await expectNoA11yViolations(finance);
    await financeContext.close();
  });
});
