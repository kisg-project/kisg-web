import type { Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PHOTO = "e2e/fixtures/files/exif-gps-rotated.jpg";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function employmentOf(userId: string) {
  const { data } = await adminClient()
    .from("employee_profiles")
    .select("nip, employment_status, ends_on, joined_on")
    .eq("user_id", userId)
    .single();
  if (!data) throw new Error("Profil kerja tidak ditemukan.");
  return data;
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function login(page: Page, user: TestUser) {
  await page.context().clearCookies();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

test.describe("Data karyawan (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("owner membuka data karyawan dan mengubah status kerja menjadi kontrak", async ({
    page,
  }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-kontrak" });
    const before = await employmentOf(employee.id);
    expect(before.nip).toMatch(/^[A-Z0-9]{2,10}-\d{4}-\d{4,}$/);
    expect(before.employment_status).toBe("tetap");

    await page.goto("/portal/owner/karyawan");
    await page.getByRole("searchbox", { name: "Cari karyawan" }).fill(employee.email);
    const card = page.getByRole("listitem", { name: employee.fullName });
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const box = page.getByRole("dialog", { name: employee.fullName, exact: true });
    await box.getByRole("link", { name: "Data karyawan" }).click();
    await expect(page).toHaveURL(`/portal/owner/karyawan/${employee.id}`);
    await expect(page.getByRole("heading", { level: 1, name: employee.fullName })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Profil kerja" }).getByText(before.nip),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: `Ubah profil kerja ${employee.fullName}` }).click();
    const form = page.getByRole("form", { name: "Profil kerja" });
    await chooseOption(page, "Status kerja", "Kontrak");
    await form.getByRole("button", { name: "Simpan profil kerja" }).click();
    await expect(form.getByText("Isi tanggal berakhir.")).toBeVisible();

    await form.getByLabel("Tanggal berakhir").fill("2027-06-30");
    await form.getByRole("button", { name: "Simpan profil kerja" }).click();
    await expect(page.getByText("Profil kerja disimpan.")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Profil kerja" }).getByText("Kontrak"),
    ).toBeVisible();

    await expect
      .poll(async () => {
        const row = await employmentOf(employee.id);
        return `${row.employment_status} ${String(row.ends_on)} ${row.nip}`;
      })
      .toBe(`kontrak 2027-06-30 ${before.nip}`);
  });

  test("alamat karyawan yang tidak ada menampilkan halaman tidak ditemukan", async ({ page }) => {
    await page.goto("/portal/owner/karyawan/00000000-0000-4000-8000-000000000000");
    await expect(page.getByText("Karyawan tidak ditemukan")).toBeVisible();
  });
});

test.describe("Data karyawan (mandiri)", () => {
  test.use({ allowedConsoleErrors: [/status of 404/] });

  test("karyawan melengkapi data pribadi, keluarga, dan rekening sendiri", async ({ page }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-mandiri" });
    await login(page, employee);

    await page.goto("/portal/akun");
    await page.getByRole("link", { name: "Lihat dan lengkapi" }).click();
    await expect(page).toHaveURL("/portal/akun/data-karyawan");
    await expect(page.getByRole("heading", { level: 1, name: "Data karyawan saya" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Ubah profil kerja/ })).toHaveCount(0);
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Ubah data pribadi" }).click();
    const personal = page.getByRole("form", { name: "Data pribadi" });
    await personal.getByLabel("Tempat lahir").fill("Bekasi");
    await personal.getByLabel("Tanggal lahir").fill("1995-04-12");
    await personal.getByLabel("Nama kontak darurat").fill("Siti Aminah");
    await personal.getByLabel("Hubungan").fill("Kakak");
    await personal.getByLabel("Nomor HP kontak darurat").fill("0812 3456 7890");
    await personal.getByRole("button", { name: "Simpan data pribadi" }).click();
    await expect(page.getByText("Data pribadi disimpan.")).toBeVisible();

    await page.getByRole("button", { name: "Tambah anggota keluarga" }).click();
    const family = page.getByRole("form", { name: "Anggota keluarga" });
    await family.getByLabel("Nama lengkap").fill("Rafa Putra");
    await family.getByLabel("Tanggal lahir").fill("2021-02-01");
    await family.getByLabel("Tanggungan (BPJS dan pajak)").check();
    await family.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Anggota keluarga ditambahkan.")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Keluarga" }).getByText("Rafa Putra"),
    ).toBeVisible();

    await page.getByRole("button", { name: "Ubah rekening dan identitas" }).click();
    const sensitive = page.getByRole("form", { name: "Rekening dan identitas" });
    await sensitive.getByLabel("NIK (KTP)").fill("12345");
    await sensitive.getByRole("button", { name: "Simpan" }).click();
    await expect(sensitive.getByText("NIK harus 16 angka.")).toBeVisible();
    await sensitive.getByLabel("NIK (KTP)").fill("3275 0112 3456 7890");
    await sensitive.getByLabel("Nama bank").fill("BCA");
    await sensitive.getByLabel("Nomor rekening").fill("1234567890");
    await sensitive.getByLabel("Nama pemilik rekening").fill(employee.fullName);
    await sensitive.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Data rekening dan identitas disimpan.")).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Rekening dan identitas" })
        .getByText("•••• 7890", { exact: true }),
    ).toBeVisible();

    const admin = adminClient();
    await expect
      .poll(async () => {
        const { data } = await admin
          .from("employee_personal")
          .select("birth_place, birth_date, emergency_phone")
          .eq("user_id", employee.id)
          .maybeSingle();
        return data
          ? `${String(data.birth_place)} ${String(data.birth_date)} ${String(data.emergency_phone)}`
          : "";
      })
      .toBe("Bekasi 1995-04-12 +6281234567890");
    const { data: members } = await admin
      .from("employee_family")
      .select("full_name, relation, is_dependent")
      .eq("user_id", employee.id);
    expect(members).toEqual([{ full_name: "Rafa Putra", relation: "anak", is_dependent: true }]);
    const { data: secret } = await admin
      .from("employee_sensitive")
      .select("nik, bank_account_number")
      .eq("user_id", employee.id)
      .single();
    expect(secret).toEqual({ nik: "3275011234567890", bank_account_number: "1234567890" });

    await page.goto(`/portal/owner/karyawan/${employee.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
  });
});

test.describe("Dokumen karyawan", () => {
  test("karyawan mengunggah, mengubah, dan menghapus dokumen; owner melihat dokumen karyawan", async ({
    browser,
  }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "hr-dokumen" });
    const context = await browser.newContext({ storageState: undefined });
    const page = await context.newPage();
    await login(page, employee);
    await page.goto("/portal/akun/data-karyawan");
    const region = page.getByRole("region", { name: "Dokumen" });
    await expect(region.getByText("Belum ada dokumen.")).toBeVisible();

    await region.getByRole("button", { name: "Unggah dokumen" }).click();
    const dialog = page.getByRole("dialog", { name: "Unggah dokumen" });
    await dialog.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(dialog.getByText("Pilih jenis dokumen.")).toBeVisible();
    await chooseOption(page, "Jenis dokumen", "SIM");
    await dialog.getByLabel("Tanggal terbit (opsional)").fill("2026-12-01");
    await dialog.getByLabel("Berlaku sampai (opsional)").fill("2026-11-01");
    await dialog.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(
      dialog.getByText("Tanggal berlaku tidak boleh sebelum tanggal terbit."),
    ).toBeVisible();
    await dialog.getByLabel("Berlaku sampai (opsional)").fill("2031-12-01");
    await dialog.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(dialog.getByText("Pilih foto atau PDF dokumen.")).toBeVisible();
    await dialog.getByLabel("File dokumen").setInputFiles(PHOTO);
    await dialog.getByRole("button", { name: "Simpan dokumen" }).click();
    await expect(page.getByText("Dokumen tersimpan.")).toBeVisible();
    const item = region.getByRole("listitem", { name: "SIM" });
    await expect(item.getByText("Berlaku sampai 1 Desember 2031")).toBeVisible();
    await expectNoA11yViolations(page);

    const admin = adminClient();
    const { data: rows } = await admin
      .from("employee_documents")
      .select("id, kind, path, mime_type, issued_on, expires_on")
      .eq("user_id", employee.id);
    expect(rows?.map((row) => [row.kind, row.issued_on, row.expires_on])).toEqual([
      ["sim", "2026-12-01", "2031-12-01"],
    ]);
    const doc = rows?.[0];
    expect(doc?.path).toMatch(new RegExp(`^${employee.id}/`));
    const { data: stored } = await admin.storage
      .from("employee-documents")
      .download(doc?.path ?? "");
    expect(stored?.size ?? Infinity).toBeLessThanOrEqual(800 * 1024);
    const opened = await page.request.get(`/portal/akun/berkas?dokumen=${doc?.id ?? ""}`, {
      maxRedirects: 0,
    });
    expect(opened.status()).toBe(307);
    expect(opened.headers().location).toContain("/storage/v1/object/sign/employee-documents/");

    const blocked = await page.request.post("/portal/akun/berkas", {
      multipart: {
        karyawan: "00000000-0000-4000-8000-000000000001",
        file: { name: "kk.pdf", mimeType: "application/pdf", buffer: PDF },
      },
    });
    expect(blocked.status()).toBe(403);

    await item.getByRole("button", { name: "Ubah SIM" }).click();
    const edit = page.getByRole("dialog", { name: "Ubah SIM" });
    await edit.getByLabel("Nomor dokumen (opsional)").fill("1234-5678-9012");
    await edit.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Dokumen diperbarui.")).toBeVisible();
    await expect(item.getByText(/No\. 1234-5678-9012/)).toBeVisible();
    await context.close();

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto(`/portal/owner/karyawan/${employee.id}`);
    const ownerRegion = owner.getByRole("region", { name: "Dokumen" });
    await expect(ownerRegion.getByRole("listitem", { name: "SIM" })).toBeVisible();
    await ownerRegion.getByRole("button", { name: "Hapus SIM" }).click();
    await owner
      .getByRole("dialog", { name: "Hapus SIM?" })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(owner.getByText("Dokumen dihapus.")).toBeVisible();
    await expect(ownerRegion.getByText("Belum ada dokumen.")).toBeVisible();
    await ownerContext.close();

    const { data: removed } = await admin
      .from("employee_documents")
      .select("deleted_at")
      .eq("id", doc?.id ?? "")
      .single();
    expect(removed?.deleted_at).not.toBeNull();
  });
});
