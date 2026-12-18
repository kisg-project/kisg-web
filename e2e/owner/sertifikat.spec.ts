import { randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await adminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  return data?.full_name ?? "";
}

async function createPosition(stamp: string) {
  const admin = adminClient();
  const { data: root } = await admin
    .from("positions")
    .select("id, department_id")
    .eq("code", "direktur_utama")
    .single();
  const title = `Pengawas Uji ${stamp}`;
  const { data, error } = await admin
    .from("positions")
    .insert({
      code: `uji_sertifikat_${stamp}`,
      title,
      department_id: root?.department_id ?? "",
      parent_id: root?.id ?? null,
      level: 6,
      sort_order: 32_000,
      default_role: "site_supervisor",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, title };
}

async function holdPosition(positionId: string, userId: string) {
  const admin = adminClient();
  const { data: held } = await admin
    .from("position_holders")
    .select("id")
    .eq("position_id", positionId)
    .eq("user_id", userId)
    .is("ended_at", null)
    .maybeSingle();
  if (held) return;
  const { error } = await admin
    .from("position_holders")
    .insert({ position_id: positionId, user_id: userId });
  if (error) throw new Error(error.message);
}

test.describe("Sertifikat wajib", () => {
  test("HR mengatur sertifikat wajib, atasan melihat kekurangan, karyawan mengunggah sertifikat", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const admin = adminClient();
    const stamp = randomUUID().slice(0, 6);
    const position = await createPosition(stamp);
    const hr = await createPortalUser({ role: "hr_manager", prefix: `hr-sertifikat-${stamp}` });
    const manager = await createPortalUser({
      role: "site_manager",
      prefix: `atasan-sert-${stamp}`,
    });
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `pengawas-sert-${stamp}`,
    });
    const name = await nameOf(employee.id);
    await holdPosition(position.id, employee.id);
    {
      const { error } = await admin
        .from("employee_profiles")
        .upsert({ user_id: employee.id, manager_id: manager.id }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
    }

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/sertifikat");
    await expect(hrPage.getByRole("heading", { level: 1, name: "Sertifikat" })).toBeVisible();
    await hrPage.getByRole("button", { name: "Jenis sertifikat", exact: true }).click();
    await hrPage.getByRole("button", { name: "Tambah sertifikat" }).click();
    const typeDialog = hrPage.getByRole("dialog", { name: "Jenis sertifikat" });
    const typeName = `Ahli K3 Uji ${stamp}`;
    await typeDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(typeDialog.getByText("Isi nama sertifikat minimal 3 karakter.")).toBeVisible();
    await typeDialog.getByLabel("Nama sertifikat").fill(typeName);
    await typeDialog.getByLabel("Penerbit").fill("Kemnaker");
    await typeDialog.getByLabel("Masa berlaku (bulan)").fill("36");
    await typeDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(hrPage.getByText("Jenis sertifikat ditambahkan.")).toBeVisible();
    await expect(hrPage.getByText("Jenis sertifikat ditambahkan.")).toBeHidden();
    const { data: type } = await admin
      .from("certificate_types")
      .select("id, issuer, valid_months")
      .eq("name", typeName)
      .single();
    expect(type).toMatchObject({ issuer: "Kemnaker", valid_months: 36 });

    await hrPage.getByRole("button", { name: "Tambah sertifikat" }).click();
    await typeDialog.getByLabel("Nama sertifikat").fill(typeName.toUpperCase());
    await typeDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(typeDialog.getByText("Nama sertifikat sudah dipakai.")).toBeVisible();
    await typeDialog.getByRole("button", { name: "Batal" }).click();

    await hrPage.getByRole("button", { name: "Wajib per jabatan" }).click();
    const row = hrPage.getByRole("listitem", { name: `Jabatan ${position.title}` });
    await expect(row.getByText("Tanpa sertifikat wajib")).toBeVisible();
    await row.getByRole("button", { name: "Atur" }).click();
    const requireDialog = hrPage.getByRole("dialog", {
      name: `Sertifikat wajib ${position.title}`,
    });
    await requireDialog.getByRole("checkbox", { name: typeName }).check();
    await requireDialog.getByRole("button", { name: "Simpan" }).click();
    await expect(hrPage.getByText("Sertifikat wajib disimpan.")).toBeVisible();
    await expect(row.getByText(typeName)).toBeVisible();
    const { data: links } = await admin
      .from("position_certificates")
      .select("certificate_type_id")
      .eq("position_id", position.id);
    expect(links?.map((link) => link.certificate_type_id)).toEqual([type?.id]);
    await expect(hrPage.getByText("Sertifikat wajib disimpan.")).toBeHidden();
    await expectNoA11yViolations(hrPage);
    await expectResponsive(hrPage);

    const managerPage = await login(browser, manager);
    await managerPage.goto("/portal/sertifikat");
    await expect(managerPage.getByRole("button", { name: "Wajib per jabatan" })).toHaveCount(0);
    const card = managerPage.getByRole("listitem", { name: `Sertifikat ${name}` });
    await expect(card.getByText("Belum ada")).toBeVisible();
    await expectNoA11yViolations(managerPage);

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/akun/data-karyawan");
    const required = employeePage.getByRole("region", { name: "Sertifikat wajib" });
    await expect(required.getByText(typeName)).toBeVisible();
    await expect(required.getByText("Belum ada")).toBeVisible();
    const documents = employeePage.getByRole("region", { name: "Dokumen" });
    await documents.getByRole("button", { name: "Unggah dokumen" }).click();
    const upload = employeePage.getByRole("dialog", { name: "Unggah dokumen" });
    await chooseOption(employeePage, "Jenis dokumen", "Sertifikat");
    await upload.getByLabel("File dokumen").setInputFiles({
      name: "k3.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await upload.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(upload.getByText("Pilih jenis sertifikat.")).toBeVisible();
    await chooseOption(employeePage, "Jenis sertifikat", typeName);
    await expect(upload.getByText("Berlaku 36 bulan sejak tanggal terbit")).toBeVisible();
    await upload.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(
      upload.getByText("Isi tanggal terbit atau tanggal berlaku sertifikat."),
    ).toBeVisible();
    await upload.getByLabel("Tanggal terbit (opsional)").fill("2026-01-10");
    await upload.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(employeePage.getByText("Dokumen tersimpan.")).toBeVisible();
    await expect(documents.getByRole("listitem", { name: typeName })).toBeVisible();
    await expect(required.getByText("Berlaku", { exact: true })).toBeVisible();
    const { data: saved } = await admin
      .from("employee_documents")
      .select("kind, certificate_type_id, issued_on, expires_on")
      .eq("user_id", employee.id)
      .single();
    expect(saved).toEqual({
      kind: "sertifikat",
      certificate_type_id: type?.id,
      issued_on: "2026-01-10",
      expires_on: "2029-01-09",
    });
    await expect(employeePage.getByText("Dokumen tersimpan.")).toBeHidden();
    await expectNoA11yViolations(employeePage);

    await managerPage.reload();
    await expect(card).toHaveCount(0);
    await managerPage.getByRole("button", { name: /^Semua/ }).click();
    await expect(card.getByText("Berlaku", { exact: true })).toBeVisible();

    for (const page of [hrPage, managerPage, employeePage]) await page.context().close();
  });

  test("owner melihat tanda sertifikat kurang di daftar karyawan", async ({ browser }) => {
    const admin = adminClient();
    const stamp = randomUUID().slice(0, 6);
    const position = await createPosition(stamp);
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `kurang-sert-${stamp}`,
    });
    const name = await nameOf(employee.id);
    const { data: type, error } = await admin
      .from("certificate_types")
      .insert({ name: `Sertifikat Uji ${stamp}`, valid_months: 12 })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { error: linkError } = await admin
      .from("position_certificates")
      .insert({ position_id: position.id, certificate_type_id: type.id });
    if (linkError) throw new Error(linkError.message);
    await holdPosition(position.id, employee.id);

    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/owner/karyawan");
    await page.getByLabel("Cari karyawan").fill(name);
    const item = page.getByRole("listitem").filter({ hasText: name });
    await expect(item.getByText("Sertifikat kurang")).toBeVisible();
    await context.close();
  });
});

test.describe("Sertifikat (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka halaman sertifikat", async ({ page, consoleErrors }) => {
    await page.goto("/portal/sertifikat");
    await expectNotFound(page, consoleErrors);
  });
});
