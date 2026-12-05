import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

function yesterdayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() - 86_400_000),
  );
}

function longDate(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00+07:00`));
}

async function login(page: Page, user: TestUser) {
  await page.context().clearCookies();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

async function forgottenDay(user: TestUser) {
  const workDate = yesterdayWib();
  const { data, error } = await adminClient()
    .from("attendance_records")
    .insert({
      user_id: user.id,
      work_date: workDate,
      clock_in_at: `${workDate}T09:00:00+07:00`,
      clock_in_lat: -6.25,
      clock_in_lng: 107.05,
      clock_in_photo_path: `${user.id}/${workDate}/masuk-${randomUUID()}.webp`,
      forgot_clock_out: true,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat absen kemarin: ${error.message}`);
  return { recordId: data.id, workDate };
}

async function correctionsOf(userId: string) {
  const { data } = await adminClient()
    .from("attendance_corrections")
    .select("id, status, clock_out_at, reason")
    .eq("user_id", userId);
  return data ?? [];
}

test.describe("Koreksi jam pulang", () => {
  test("lupa clock out: karyawan mengajukan, owner menyetujui, jam pulang tercatat", async ({
    browser,
  }) => {
    const owner = await createPortalUser({ role: "owner", prefix: "owner-koreksi" });
    await adminClient()
      .from("webauthn_credentials")
      .insert({ user_id: owner.id, credential_id: `uji-${randomUUID()}`, public_key: "eA" });
    const employee = await createPortalUser({ role: "site_supervisor", prefix: "lupa-pulang" });
    const { recordId, workDate } = await forgottenDay(employee);
    const date = longDate(workDate);
    const reason = `Lupa clock out karena langsung ke proyek ${randomUUID().slice(0, 6)}.`;

    const employeeContext = await browser.newContext();
    const page = await employeeContext.newPage();
    await login(page, employee);
    const reminder = page.getByRole("link", { name: /Lupa clock out 1 hari/ });
    await expect(reminder).toBeVisible();
    await reminder.click();
    await expect(page).toHaveURL(/\/portal\/absensi/);

    const section = page.getByRole("region", { name: "Koreksi jam pulang" });
    await expect(section.getByText(`Lupa clock out ${date}`)).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Riwayat absensi" }).getByText("Lupa clock out"),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await section.getByRole("button", { name: `Ajukan koreksi jam pulang ${date}` }).click();
    const dialog = page.getByRole("dialog", { name: "Koreksi jam pulang" });
    await expect(dialog.getByText(`${date}, masuk 09.00 WIB`, { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Ajukan koreksi" }).click();
    await expect(dialog.getByText("Isi jam pulang.")).toBeVisible();
    await expect(dialog.getByText(/minimal 10 karakter/)).toBeVisible();
    await expectNoA11yViolations(page);

    await dialog.getByLabel("Jam pulang sebenarnya").fill("08:00");
    await dialog.getByLabel("Alasan").fill(reason);
    await dialog.getByRole("button", { name: "Ajukan koreksi" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Jam pulang harus setelah jam masuk.");
    expect(await correctionsOf(employee.id)).toEqual([]);

    await dialog.getByLabel("Jam pulang sebenarnya").fill("17:10");
    await dialog.getByRole("button", { name: "Ajukan koreksi" }).click();
    await expect(page.getByText("Koreksi jam pulang diajukan.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(section.getByText("Menunggu persetujuan", { exact: true })).toBeVisible();
    await expect(
      section.getByRole("button", { name: `Ajukan koreksi jam pulang ${date}` }),
    ).toHaveCount(0);

    const [request] = await correctionsOf(employee.id);
    expect(request).toMatchObject({ status: "menunggu", reason });
    expect(Date.parse(request?.clock_out_at ?? "")).toBe(Date.parse(`${workDate}T17:10:00+07:00`));
    const { data: task } = await adminClient()
      .from("approval_tasks")
      .select("assignee_ids")
      .eq("doc_type", "koreksi_absen")
      .eq("doc_id", request?.id ?? "")
      .eq("status", "menunggu")
      .single();
    const assignees = [...(task?.assignee_ids ?? [])].sort();
    expect(assignees.length).toBeGreaterThan(0);
    expect(assignees).not.toContain(employee.id);
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("user_id, kind, href")
          .eq("dedupe_key", `koreksi-absen:${request?.id ?? ""}:diajukan`);
        return (data ?? [])
          .filter(
            (row) => row.kind === "koreksi_absen_diajukan" && row.href === "/portal/persetujuan",
          )
          .map((row) => row.user_id)
          .sort();
      })
      .toEqual(assignees);

    const ownerContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    await login(ownerPage, owner);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", {
      name: `Koreksi jam pulang ${employee.fullName}`,
    });
    await expect(card.getByText(reason, { exact: false })).toBeVisible();
    await expect(card.getByText("Masuk 09.00 WIB, pulang 17.10 WIB")).toBeVisible();
    await expectNoA11yViolations(ownerPage);
    await card.getByRole("button", { name: "Setujui" }).click();
    const sign = ownerPage.getByRole("dialog", { name: "Setujui pengajuan" });
    await sign.getByRole("button", { name: "Pakai password" }).click();
    await sign.getByLabel("Password akun Anda", { exact: true }).fill(owner.password);
    await sign.getByRole("button", { name: "Setujui" }).click();
    await expect(ownerPage.getByText("Pengajuan disetujui.")).toBeVisible();
    await expect(sign).toBeHidden();

    const { data: record } = await adminClient()
      .from("attendance_records")
      .select("clock_out_at, clock_out_correction_id")
      .eq("id", recordId)
      .single();
    expect(Date.parse(record?.clock_out_at ?? "")).toBe(Date.parse(`${workDate}T17:10:00+07:00`));
    expect(record?.clock_out_correction_id).toBe(request?.id);
    const { data: stamp } = await adminClient()
      .from("approval_stamps")
      .select("doc_type, signer_id")
      .eq("doc_id", request?.id ?? "")
      .single();
    expect(stamp).toEqual({ doc_type: "koreksi_absen", signer_id: owner.id });
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("kind, title")
          .eq("user_id", employee.id)
          .eq("dedupe_key", `koreksi-absen:${request?.id ?? ""}:diputuskan`);
        return data ?? [];
      })
      .toEqual([{ kind: "koreksi_absen_diputuskan", title: "Koreksi jam pulang disetujui" }]);

    await page.reload();
    await expect(section.getByText("Disetujui", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Riwayat absensi" }).getByText("Jam pulang dikoreksi"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Lupa clock out 1 hari/ })).toHaveCount(0);

    await ownerPage.goto(`/portal/owner/absensi?tanggal=${workDate}`);
    await ownerPage.getByRole("button", { name: `Lihat detail ${employee.fullName}` }).click();
    await expect(
      ownerPage
        .getByRole("dialog", { name: employee.fullName })
        .getByText("Jam pulang dikoreksi", { exact: true }),
    ).toBeVisible();

    await ownerContext.close();
    await employeeContext.close();
  });

  test("karyawan lain tidak melihat koreksi orang lain", async ({ page }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "koreksi-a" });
    const { recordId, workDate } = await forgottenDay(employee);
    const { error } = await adminClient()
      .from("attendance_corrections")
      .insert({
        user_id: employee.id,
        record_id: recordId,
        work_date: workDate,
        clock_out_at: `${workDate}T17:00:00+07:00`,
        reason: "Lupa clock out karena rapat sampai malam.",
      });
    expect(error).toBeNull();
    const other = await createPortalUser({ role: "marketing", prefix: "koreksi-b" });
    await login(page, other);
    await page.goto("/portal/absensi");
    await expect(page.getByRole("region", { name: "Koreksi jam pulang" })).toHaveCount(0);
    await page.goto("/portal/persetujuan");
    await expect(
      page.getByRole("listitem", { name: `Koreksi jam pulang ${employee.fullName}` }),
    ).toHaveCount(0);
  });
});
