import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Browser, Download, Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

function wibMonth(offsetMonths = 0): string {
  const [year = 2000, month = 1] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year, month - 1 + offsetMonths, 1)).toISOString().slice(0, 7);
}

async function freeDays(month: string): Promise<[string, string]> {
  const { data, error } = await adminClient()
    .from("public_holidays")
    .select("holiday_on")
    .gte("holiday_on", `${month}-01`)
    .lte("holiday_on", `${month}-28`);
  if (error) throw new Error(error.message);
  const taken = new Set(data.map((row) => row.holiday_on));
  for (let day = 1; day < 28; day += 1) {
    const first = `${month}-${String(day).padStart(2, "0")}`;
    const second = `${month}-${String(day + 1).padStart(2, "0")}`;
    if (!taken.has(first) && !taken.has(second)) return [first, second];
  }
  throw new Error("Tidak ada dua hari kerja berurutan.");
}

async function seed(employee: TestUser, hrId: string, stamp: string) {
  const admin = adminClient();
  const [first, second] = await freeDays(wibMonth());
  const schedule = await admin.from("work_schedules").insert({
    scope: "karyawan",
    user_id: employee.id,
    start_time: "08:00",
    end_time: "17:00",
    workdays: [1, 2, 3, 4, 5, 6, 7],
    late_tolerance_min: 0,
  });
  if (schedule.error) throw new Error(schedule.error.message);
  const type = await admin
    .from("leave_types")
    .select("id")
    .eq("name", "Cuti tahunan")
    .eq("is_active", true)
    .single();
  if (type.error) throw new Error(type.error.message);
  const leaveNumber = `CUTI-2099-${String(randomInt(10_000, 99_999))}`;
  const leave = await admin.from("leave_requests").insert({
    number: leaveNumber,
    user_id: employee.id,
    type_id: type.data.id,
    type_name: "Cuti tahunan",
    uses_balance: true,
    paid: true,
    starts_on: first,
    ends_on: second,
    days: 2,
    reason: `Pulang kampung laporan ${stamp}`,
    status: "disetujui",
    requested_by: employee.id,
    decided_by: hrId,
    decided_at: new Date().toISOString(),
  });
  if (leave.error) throw new Error(leave.error.message);
  const overtimeNumber = `LBR-2099-${String(randomInt(10_000, 99_999))}`;
  const overtime = await admin.from("overtime_requests").insert({
    number: overtimeNumber,
    user_id: employee.id,
    work_date: first,
    starts_at: `${first}T19:00:00+07:00`,
    ends_at: `${first}T21:00:00+07:00`,
    minutes: 120,
    day_kind: "hari_kerja",
    six_day_week: true,
    reason: `Pengecoran laporan ${stamp}`,
    status: "disetujui",
    requested_by: employee.id,
    decided_by: hrId,
    decided_at: new Date().toISOString(),
  });
  if (overtime.error) throw new Error(overtime.error.message);
  const attendance = await admin.from("attendance_records").insert({
    user_id: employee.id,
    work_date: first,
    clock_in_at: `${first}T08:00:00+07:00`,
    clock_in_lat: -6.2,
    clock_in_lng: 107,
    clock_in_photo_path: `${employee.id}/uji.webp`,
    clock_out_at: `${first}T21:00:00+07:00`,
  });
  if (attendance.error) throw new Error(attendance.error.message);
  return { leaveNumber, overtimeNumber };
}

async function download(page: Page, label: "Unduh Excel" | "Unduh PDF"): Promise<Download> {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: label }).click();
  return pending;
}

function rowOf(sheet: ExcelJS.Worksheet | undefined, column: number, value: string) {
  const rows: ExcelJS.Row[] = [];
  sheet?.eachRow((row) => {
    if (row.getCell(column).value === value) rows.push(row);
  });
  return rows[0];
}

test.describe("Laporan cuti dan lembur", () => {
  test("HR melihat rekap bulan ini lalu mengunduh Excel dan PDF", async ({ browser }) => {
    test.setTimeout(120_000);
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-laporan-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `laporan-cuti-${stamp}`,
    });
    const { leaveNumber, overtimeNumber } = await seed(employee, hr.id, stamp);

    const page = await login(browser, hr);
    await page.goto("/portal/cuti");
    await page.getByRole("link", { name: "Laporan", exact: true }).click();
    await expect(page).toHaveURL(/\/portal\/cuti\/laporan$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Laporan cuti dan lembur" }),
    ).toBeVisible();
    const recap = page.getByRole("listitem", { name: `Rekap ${employee.fullName}` });
    await expect(recap.getByText("Cuti 2 hari")).toBeVisible();
    await expect(recap.getByText("Lembur 1 kali, dibayar 2 jam, setara 3,5 jam")).toBeVisible();
    await expect(page.getByRole("group", { name: "Ringkasan laporan" })).toContainText(
      "Upah lembur",
    );
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await (await download(page, "Unduh Excel")).path());
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Rekap",
      "Cuti dan izin",
      "Lembur",
    ]);
    const rekap = workbook.getWorksheet("Rekap");
    expect(rekap?.getRow(5).getCell(3).value).toBe("Cuti (hari)");
    expect(rekap?.getRow(5).getCell(9).value).toBe("Upah lembur");
    const person = rowOf(rekap, 1, employee.fullName);
    expect(person?.getCell(3).value).toBe(2);
    expect(person?.getCell(3).numFmt).toBe("#,##0.0");
    expect(person?.getCell(7).value).toBe(2);
    expect(person?.getCell(8).value).toBe(3.5);
    const leaveRow = rowOf(workbook.getWorksheet("Cuti dan izin"), 1, leaveNumber);
    expect(leaveRow?.getCell(7).value).toBe(2);
    const overtimeRow = rowOf(workbook.getWorksheet("Lembur"), 1, overtimeNumber);
    expect(overtimeRow?.getCell(4).value).toBe("19.00 sampai 21.00");
    expect(overtimeRow?.getCell(8).value).toBe(2);

    const pdf = (await readFile(await (await download(page, "Unduh PDF")).path())).toString(
      "latin1",
    );
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf).toContain("Laporan cuti, izin, dan lembur");
    expect(pdf).toContain("Rekap per karyawan");
    expect(pdf).toContain("Halaman 1 dari");
    expect(pdf).toContain(employee.fullName);
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("audit_log")
          .select("new_data")
          .eq("table_name", "ekspor")
          .eq("row_id", "laporan_cuti_lembur")
          .eq("actor_id", hr.id);
        return data?.length ?? 0;
      })
      .toBe(2);

    await page.getByRole("combobox", { name: "Bulan", exact: true }).click();
    const previous = wibMonth(-1);
    const label = new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${previous}-01T00:00:00Z`));
    await page.getByRole("option", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`bulan=${previous}$`));
    await expect(page.getByRole("listitem", { name: `Rekap ${employee.fullName}` })).toHaveCount(0);
    await page.context().close();
  });

  test("marketing tidak melihat cuti dan lembur karyawan lain", async ({ browser }) => {
    const stamp = randomUUID().slice(0, 6);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-laporan-akses-${stamp}` });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `laporan-akses-${stamp}`,
    });
    await seed(employee, hr.id, stamp);
    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    await page.goto("/portal/lembur");
    await page.getByRole("link", { name: "Laporan", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Laporan cuti dan lembur" }),
    ).toBeVisible();
    await expect(page.getByRole("listitem", { name: `Rekap ${employee.fullName}` })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await context.close();
  });
});
