import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

function jakartaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

async function checklistOf(userId: string, kind: "onboarding" | "offboarding") {
  const { data, error } = await adminClient()
    .from("hr_checklists")
    .select("id, status, deactivated_at")
    .eq("user_id", userId)
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

async function lendAsset(userId: string) {
  const supabase = adminClient();
  const tag = randomUUID().slice(0, 8);
  const { data: asset, error } = await supabase
    .from("assets")
    .insert({
      code: `AST-E2E-${tag}`,
      name: `HP uji ${tag}`,
      category: "hp",
      purchase_date: "2026-01-01",
      purchase_price: 3_000_000,
      useful_life_months: 24,
      status: "dipegang",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const { data: handover, error: handoverError } = await supabase
    .from("asset_assignments")
    .insert({
      asset_id: asset.id,
      number: `BAST-E2E-${tag}`,
      user_id: userId,
      condition_out: "baik",
    })
    .select("id")
    .single();
  if (handoverError) throw new Error(handoverError.message);
  return handover.id;
}

test.describe("Onboarding dan offboarding (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("onboarding dibuat otomatis saat akun karyawan dibuat dan tugas bisa ditandai", async ({
    page,
  }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "onboarding" });
    const list = await checklistOf(employee.id, "onboarding");
    expect(list.status).toBe("berjalan");

    await page.goto(`/portal/onboarding?checklist=${list.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Onboarding" })).toBeVisible();
    const detail = page.getByRole("dialog", { name: `Onboarding ${employee.fullName}` });
    await expect(detail).toBeVisible();
    await expectNoA11yViolations(page);
    const task = detail.getByRole("listitem", { name: "Kontrak kerja ditandatangani" });
    await task.getByRole("button", { name: /^Tandai selesai/ }).click();
    await expect(page.getByText("Tugas ditandai selesai.")).toBeVisible();
    await expect(task.getByText("Selesai", { exact: true })).toBeVisible();

    const { data } = await adminClient()
      .from("hr_checklist_tasks")
      .select("done_at, done_by")
      .eq("checklist_id", list.id)
      .eq("title", "Kontrak kerja ditandatangani")
      .single();
    expect(data?.done_at).not.toBeNull();
    await detail.getByRole("button", { name: "Tutup" }).click();
    await expectResponsive(page);
  });

  test("template checklist bisa ditambah dan dihapus, tugas otomatis tidak bisa dihapus", async ({
    page,
  }) => {
    const title = `Tugas uji ${randomUUID().slice(0, 6)}`;
    await page.goto("/portal/onboarding");
    await page.getByRole("button", { name: "Atur template" }).click();
    const templates = page.getByRole("dialog", { name: "Template checklist" });
    await templates.getByRole("button", { name: "Offboarding" }).click();
    await expect(
      templates.getByRole("listitem", { name: "Semua aset dikembalikan" }).getByText("Otomatis"),
    ).toBeVisible();
    await expect(
      templates.getByRole("button", { name: "Hapus tugas Semua aset dikembalikan" }),
    ).toHaveCount(0);

    await templates.getByRole("button", { name: "Tambah tugas" }).click();
    const form = page.getByRole("form", { name: "Tambah tugas Offboarding" });
    await form.getByLabel("Nama tugas").fill("ab");
    await form.getByRole("button", { name: "Simpan tugas" }).click();
    await expect(form.getByText("Isi nama tugas minimal 3 karakter.")).toBeVisible();
    await expect(form.getByText("Pilih pihak yang mengerjakan.")).toBeVisible();
    await form.getByLabel("Nama tugas").fill(title);
    await choose(page, form, "Dikerjakan oleh", "Keuangan");
    await form.getByLabel("Tenggat (hari)").fill("2");
    await choose(page, form, "Dari hari terakhir", "Sebelum");
    await form.getByRole("button", { name: "Simpan tugas" }).click();
    await expect(page.getByText("Tugas template ditambahkan.")).toBeVisible();
    await expect(templates.getByRole("listitem", { name: title })).toContainText(
      "Keuangan, 2 hari sebelum hari terakhir",
    );
    const { data: saved } = await adminClient()
      .from("hr_checklist_templates")
      .select("id, party, due_days")
      .eq("title", title)
      .single();
    expect(saved).toMatchObject({ party: "keuangan", due_days: -2 });

    await templates.getByRole("button", { name: `Hapus tugas ${title}` }).click();
    await page.getByRole("button", { name: "Ya, hapus" }).click();
    await expect(page.getByText("Tugas template dihapus.")).toBeVisible();
    await expect(templates.getByRole("listitem", { name: title })).toHaveCount(0);
    const { data: removed } = await adminClient()
      .from("hr_checklist_templates")
      .select("deleted_at")
      .eq("id", saved?.id ?? "")
      .single();
    expect(removed?.deleted_at).not.toBeNull();
  });

  test("offboarding menunggu aset kembali dan exit interview, lalu akun dinonaktifkan otomatis", async ({
    page,
    browser,
  }) => {
    test.setTimeout(150_000);
    const employee = await createPortalUser({ role: "site_supervisor", prefix: "offboarding" });
    const handoverId = await lendAsset(employee.id);

    await page.goto("/portal/onboarding");
    await page.getByRole("button", { name: "Mulai offboarding" }).click();
    const form = page.getByRole("form", { name: "Mulai offboarding" });
    await form.getByRole("button", { name: "Mulai offboarding" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await expect(form.getByText("Pilih alasan berhenti.")).toBeVisible();
    await expect(form.getByText("Isi hari kerja terakhir.")).toBeVisible();
    await choose(page, form, "Karyawan", employee.fullName);
    await choose(page, form, "Alasan berhenti", "Mengundurkan diri");
    await form.getByLabel("Hari kerja terakhir").fill(jakartaToday());
    await form.getByLabel("Catatan (opsional)").fill("Pindah ke luar kota");
    await form.getByRole("button", { name: "Mulai offboarding" }).click();
    await expect(page.getByText("Offboarding dimulai. Pihak terkait diberi tahu.")).toBeVisible();

    const list = await checklistOf(employee.id, "offboarding");
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("href")
          .eq("user_id", employee.id)
          .eq("dedupe_key", `checklist:${list.id}`)
          .maybeSingle();
        return data?.href ?? null;
      })
      .toBe("/portal/akun#checklist");

    await page.goto(`/portal/onboarding?checklist=${list.id}`);
    let detail = page.getByRole("dialog", { name: `Offboarding ${employee.fullName}` });
    const assetTask = detail.getByRole("listitem", { name: "Semua aset dikembalikan" });
    await expect(
      assetTask.getByText("Selesai otomatis setelah semua aset diterima kembali."),
    ).toBeVisible();
    await expect(assetTask.getByRole("button")).toHaveCount(0);

    const employeeContext = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const employeePage = await employeeContext.newPage();
    await employeePage.goto("/portal/login");
    await loginViaForm(employeePage, employee);
    await expect(employeePage).not.toHaveURL(/\/login/);
    await employeePage.goto("/portal/akun#checklist");
    const mine = employeePage.getByRole("article", { name: "Offboarding saya" });
    await expect(mine).toBeVisible();
    await mine.getByRole("button", { name: "Isi exit interview" }).click();
    const exit = employeePage.getByRole("form", { name: `Exit interview ${employee.fullName}` });
    await exit.getByRole("button", { name: "Simpan jawaban" }).click();
    await expect(exit.getByText("Pilih alasan utama berhenti.")).toBeVisible();
    await choose(employeePage, exit, "Alasan utama berhenti", "Lokasi kerja");
    await choose(employeePage, exit, "Nilai pengalaman kerja", "4, baik");
    await choose(employeePage, exit, "Bersedia bekerja lagi di KIS", "Ya");
    await exit.getByLabel("Yang paling disukai (opsional)").fill("Tim lapangan kompak");
    await exit.getByRole("button", { name: "Simpan jawaban" }).click();
    await expect(employeePage.getByText("Exit interview disimpan.")).toBeVisible();
    const { data: answer } = await adminClient()
      .from("exit_interviews")
      .select("reason, rating, would_return")
      .eq("checklist_id", list.id)
      .single();
    expect(answer).toEqual({ reason: "lokasi", rating: 4, would_return: true });

    const { error: returnError } = await adminClient()
      .from("asset_assignments")
      .update({ returned_at: new Date().toISOString(), condition_in: "baik" })
      .eq("id", handoverId);
    expect(returnError).toBeNull();

    await page.reload();
    detail = page.getByRole("dialog", { name: `Offboarding ${employee.fullName}` });
    await expect(detail.getByRole("listitem", { name: "Semua aset dikembalikan" })).toContainText(
      "Selesai",
    );
    await expect(detail.getByText("Tim lapangan kompak")).toBeVisible();
    const pending = detail.getByRole("button", { name: /^Tandai selesai/ });
    while ((await pending.count()) > 0) {
      const before = await pending.count();
      await pending.first().click();
      await expect(pending).toHaveCount(before - 1);
    }
    const { data: open } = await adminClient()
      .from("profiles")
      .select("is_active")
      .eq("id", employee.id)
      .single();
    expect(open?.is_active).toBe(true);

    const supabase = adminClient();
    const { data: row } = await supabase
      .from("hr_checklists")
      .select("last_day")
      .eq("id", list.id)
      .single();
    const yesterday = new Date(`${row?.last_day ?? jakartaToday()}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    await supabase
      .from("hr_checklists")
      .update({ last_day: yesterday.toISOString().slice(0, 10) })
      .eq("id", list.id);
    const { error: sweepError } = await supabase.rpc("offboarding_sweep");
    expect(sweepError).toBeNull();
    const closed = await checklistOf(employee.id, "offboarding");
    expect(closed.status).toBe("selesai");
    expect(closed.deactivated_at).not.toBeNull();
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", employee.id)
      .single();
    expect(profile?.is_active).toBe(false);
    await employeePage.goto("/portal/akun");
    await expect(employeePage).toHaveURL(/\/login/);
    await employeeContext.close();
  });
});

test.describe("Onboarding (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka daftar onboarding", async ({ page, consoleErrors }) => {
    await page.goto("/portal/onboarding");
    await expectNotFound(page, consoleErrors);
  });
});
