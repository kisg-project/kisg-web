import { randomBytes, randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function seedEmployee(user: TestUser) {
  const admin = adminClient();
  const stamp = await admin
    .from("approval_stamps")
    .insert({
      doc_type: "kontrak_kerja",
      doc_id: randomUUID(),
      subject_user_id: user.id,
      decision: "disetujui",
      signer_id: user.id,
      signer_name: user.fullName,
      signer_role: "site_supervisor",
      content_hash: randomBytes(32).toString("hex"),
      verify_code: randomBytes(32).toString("hex"),
    })
    .select("id")
    .single();
  if (stamp.error) throw new Error(stamp.error.message);
  const document = await admin
    .from("employee_documents")
    .insert({
      user_id: user.id,
      kind: "kontrak_kerja",
      path: `${user.id}/kontrak-gaji.pdf`,
      mime_type: "application/pdf",
      size_bytes: 1000,
    })
    .select("id")
    .single();
  if (document.error) throw new Error(document.error.message);
  const contract = await admin.from("employment_contracts").insert({
    number: `PK-2098-${String(Math.floor(Math.random() * 900_000) + 100_000)}`,
    user_id: user.id,
    employment_status: "tetap",
    position_name: "Pengawas Lapangan",
    starts_on: wibDate(-200),
    base_salary: 5_000_000,
    fixed_allowance: 750_000,
    title: "Perjanjian Kerja Waktu Tidak Tertentu",
    clauses: [{ title: "Masa kerja", body: "Berlaku sejak tanggal mulai." }],
    status: "berlaku",
    meterai_serial: "meterai-uji-gaji",
    started_at: new Date().toISOString(),
    employee_stamp_id: stamp.data.id,
    document_id: document.data.id,
  });
  if (contract.error) throw new Error(contract.error.message);
  const bank = await admin.from("employee_sensitive").upsert({
    user_id: user.id,
    bank_name: "BCA",
    bank_account_number: "1234567890",
    bank_account_name: user.fullName,
  });
  if (bank.error) throw new Error(bank.error.message);
}

async function componentId(name: string) {
  const { data, error } = await adminClient()
    .from("payroll_components")
    .select("id")
    .eq("name", name)
    .eq("is_active", true)
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function rowsOf(userId: string, component: string) {
  const { data, error } = await adminClient()
    .from("payroll_employee_components")
    .select("amount, percent, effective_from, effective_to, note")
    .eq("user_id", userId)
    .eq("component_id", component)
    .order("effective_from");
  if (error) throw new Error(error.message);
  return data;
}

async function openEmployee(page: Page, user: TestUser): Promise<Locator> {
  await page.getByLabel("Cari nama atau NIP").fill(user.fullName);
  await page
    .getByRole("listitem", { name: `Gaji ${user.fullName}` })
    .getByRole("button")
    .first()
    .click();
  const detail = page.getByRole("dialog", { name: user.fullName, exact: true });
  await expect(detail).toBeVisible();
  return detail;
}

test.describe("Penggajian", () => {
  test.use({ storageState: storageStateFor("finance") });

  test("keuangan memberi uang makan, menaikkannya mulai besok, lalu mengatur PTKP dan BPJS", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `gaji-${randomUUID().slice(0, 6)}`,
    });
    await seedEmployee(employee);
    const meal = await componentId("Uang makan");

    await page.goto("/portal/gaji");
    await expect(page.getByRole("heading", { level: 1, name: "Penggajian" })).toBeVisible();
    await expectNoA11yViolations(page);
    const detail = await openEmployee(page, employee);
    await expect(detail.getByText("Rp 5.000.000", { exact: true })).toBeVisible();
    await expect(detail.getByText("Rp 750.000", { exact: true })).toBeVisible();
    await expect(detail.getByText(`BCA 1234567890, ${employee.fullName}`)).toBeVisible();

    await detail.getByRole("button", { name: "Tambah komponen" }).click();
    const add = page.getByRole("dialog", { name: "Tambah komponen" });
    await add.getByRole("button", { name: "Simpan" }).click();
    await expect(add.getByText("Pilih komponen gaji.")).toBeVisible();
    await choose(page, add, "Komponen", "Uang makan, tambahan");
    await add.getByLabel("Nominal per hari hadir").fill("30000");
    await add.getByLabel("Catatan (opsional)").fill("Sesuai kebijakan kantor");
    await expectNoA11yViolations(page);
    await add.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Komponen diberikan ke karyawan.");
    await expect
      .poll(() => rowsOf(employee.id, meal))
      .toEqual([
        {
          amount: 30_000,
          percent: null,
          effective_from: wibDate(0),
          effective_to: null,
          note: "Sesuai kebijakan kantor",
        },
      ]);
    const row = detail.getByRole("listitem", { name: `Uang makan ${employee.fullName}` });
    await expect(row.getByText(/Rp 30\.000 per hari hadir/)).toBeVisible();

    await row.getByRole("button", { name: "Ubah Uang makan" }).click();
    const change = page.getByRole("dialog", { name: "Ubah Uang makan" });
    await change.getByLabel("Nominal per hari hadir").fill("35000");
    await change.getByLabel("Berlaku mulai").fill(wibDate(1));
    await change.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Nilai komponen diubah.");
    await expect
      .poll(async () =>
        (await rowsOf(employee.id, meal)).map((item) => [
          item.amount,
          item.effective_from,
          item.effective_to,
        ]),
      )
      .toEqual([
        [30_000, wibDate(0), wibDate(0)],
        [35_000, wibDate(1), null],
      ]);

    await detail.getByRole("button", { name: "Pajak dan BPJS" }).click();
    const tax = page.getByRole("dialog", { name: "Pajak dan BPJS" });
    await choose(page, tax, "Status PTKP", "K/1");
    await tax.getByRole("checkbox", { name: "Ikut Jaminan Pensiun" }).click();
    await tax.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Pajak dan BPJS karyawan disimpan.");
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("payroll_employee_settings")
          .select("ptkp_status, pph21, bpjs_kesehatan, bpjs_jht, bpjs_jp, bpjs_jkk_jkm")
          .eq("user_id", employee.id)
          .maybeSingle();
        return data;
      })
      .toEqual({
        ptkp_status: "K/1",
        pph21: true,
        bpjs_kesehatan: true,
        bpjs_jht: true,
        bpjs_jp: false,
        bpjs_jkk_jkm: true,
      });
    await expect(detail.getByText("Kesehatan, JHT, JKK dan JKM")).toBeVisible();
    await detail.getByRole("button", { name: "Tutup" }).click();
    await expectResponsive(page);
  });

  test("keuangan menambah komponen potongan persen, menolak nama kembar, lalu menghapusnya", async ({
    page,
  }) => {
    const name = `Koperasi ${randomUUID().slice(0, 6)}`;
    await page.goto("/portal/gaji");
    await page.getByRole("button", { name: "Komponen", exact: true }).click();
    await expect(page.getByRole("listitem", { name: "Komponen Gaji pokok" })).toBeVisible();
    await page.getByRole("button", { name: "Tambah komponen" }).click();
    const dialog = page.getByRole("dialog", { name: "Tambah komponen gaji" });
    await dialog.getByLabel("Nama komponen").fill(name);
    await choose(page, dialog, "Jenis", "Potongan");
    await choose(page, dialog, "Cara hitung", "Persen dari upah");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByText("Isi persen 0,01 sampai 100.")).toBeVisible();
    await dialog.getByLabel("Persen bawaan dari upah").fill("2,5");
    await expect(dialog.getByRole("checkbox", { name: "Ikut dasar iuran BPJS" })).toHaveCount(0);
    await dialog.getByRole("checkbox", { name: "Mengurangi penghasilan kena pajak" }).click();
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Komponen gaji ditambahkan.");
    const { data } = await adminClient()
      .from("payroll_components")
      .select("kind, calc, default_amount, default_percent, taxable, bpjs_base, is_active")
      .eq("name", name)
      .single();
    expect(data).toEqual({
      kind: "potongan",
      calc: "persen_upah",
      default_amount: 0,
      default_percent: 2.5,
      taxable: false,
      bpjs_base: false,
      is_active: true,
    });

    await page.getByRole("button", { name: "Tambah komponen" }).click();
    await dialog.getByLabel("Nama komponen").fill(name.toUpperCase());
    await dialog.getByLabel("Nominal bawaan per bulan").fill("10000");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Nama komponen sudah dipakai.");
    await dialog.getByRole("button", { name: "Batal" }).click();

    await page
      .getByRole("listitem", { name: `Komponen ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = page.getByRole("dialog", { name, exact: true });
    await expect(detail.getByText("2,5% dari upah").first()).toBeVisible();
    await detail.getByRole("button", { name: "Hapus" }).click();
    await page
      .getByRole("dialog", { name: `Hapus ${name}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await toastDone(page, "Komponen gaji dihapus.");
    await expect(page.getByRole("listitem", { name: `Komponen ${name}` })).toHaveCount(0);
    const { data: removed } = await adminClient()
      .from("payroll_components")
      .select("is_active")
      .eq("name", name)
      .single();
    expect(removed).toEqual({ is_active: false });
  });

  test("keuangan mengubah aturan potongan terlambat per kejadian", async ({ page }) => {
    try {
      await page.goto("/portal/gaji");
      await page.getByRole("button", { name: "Aturan", exact: true }).click();
      const rules = page.getByRole("region", { name: "Aturan gaji" });
      await expect(rules.getByText("Tanggal 1 sampai akhir bulan")).toBeVisible();
      await expectNoA11yViolations(page);
      await rules.getByRole("button", { name: "Ubah aturan gaji" }).click();
      const dialog = page.getByRole("dialog", { name: "Aturan gaji" });
      await choose(page, dialog, "Cara potong terlambat", "Nominal per kejadian");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await expect(dialog.getByText("Isi potongan per kejadian terlambat.")).toBeVisible();
      await dialog.getByLabel("Potongan per kejadian").fill("25000");
      await choose(page, dialog, "Periode mulai tanggal", "Tanggal 21");
      await expect(dialog.getByRole("status")).toContainText("Periode");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Aturan gaji disimpan.");
      await expect(rules.getByText("Rp 25.000 per kejadian setelah toleransi")).toBeVisible();
      await expect(rules.getByText("Tanggal 21 sampai 20 bulan berikutnya")).toBeVisible();
      const { data } = await adminClient()
        .from("payroll_settings")
        .select("late_mode, late_amount, period_start_day")
        .single();
      expect(data).toEqual({
        late_mode: "per_kejadian",
        late_amount: 25_000,
        period_start_day: 21,
      });
    } finally {
      await adminClient()
        .from("payroll_settings")
        .update({ late_mode: "per_menit", late_amount: 0, period_start_day: 1 })
        .eq("id", true);
    }
  });

  test("keuangan menambah tarif BPJS baru lalu menghapusnya, dan tabel TER menolak lapisan bertumpuk", async ({
    page,
  }) => {
    const from = wibDate(40);
    try {
      await page.goto("/portal/gaji");
      await page.getByRole("button", { name: "Tarif BPJS", exact: true }).click();
      const jkk = page.getByRole("region", { name: "Jaminan Kecelakaan Kerja" });
      await expect(jkk.getByText("Perusahaan 0,24%, karyawan 0%")).toBeVisible();
      await expectNoA11yViolations(page);
      await page.getByRole("button", { name: "Tarif baru" }).click();
      const dialog = page.getByRole("dialog", { name: "Tarif BPJS baru" });
      await choose(page, dialog, "Program", "Jaminan Kecelakaan Kerja");
      await expect(dialog.getByLabel("Iuran perusahaan")).toHaveValue("0,24");
      await dialog.getByLabel("Iuran perusahaan").fill("0,54");
      await dialog.getByLabel("Berlaku mulai").fill(from);
      await dialog.getByLabel("Dasar aturan (opsional)").fill("Kelompok risiko rendah");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Tarif BPJS disimpan.");
      const { data } = await adminClient()
        .from("bpjs_rates")
        .select("employer_percent, employee_percent, note")
        .eq("program", "jkk")
        .eq("effective_from", from)
        .single();
      expect(data).toEqual({
        employer_percent: 0.54,
        employee_percent: 0,
        note: "Kelompok risiko rendah",
      });
      await expect(jkk.getByText("Perusahaan 0,54%, karyawan 0%")).toBeVisible();
      await jkk
        .getByRole("button", { name: /^Hapus tarif Jaminan Kecelakaan Kerja/ })
        .first()
        .click();
      await page
        .getByRole("dialog", { name: /^Hapus tarif Jaminan Kecelakaan Kerja/ })
        .getByRole("button", { name: "Ya, hapus" })
        .click();
      await toastDone(page, "Tarif BPJS dihapus.");
      await expect(jkk.getByText("Perusahaan 0,54%, karyawan 0%")).toHaveCount(0);

      await page.getByRole("button", { name: "PPh 21", exact: true }).click();
      await expect(page.getByRole("heading", { name: "TER kategori A, 44 lapisan" })).toBeVisible();
      await expect(page.getByRole("listitem", { name: "PTKP K/1" })).toContainText("TER B");
      await page.getByRole("button", { name: "TER kategori C", exact: true }).click();
      await expect(page.getByRole("heading", { name: "TER kategori C, 41 lapisan" })).toBeVisible();
      await page.getByRole("button", { name: "Tambah lapisan" }).click();
      const bracket = page.getByRole("dialog", { name: "Tambah lapisan tarif" });
      await bracket.getByLabel("Penghasilan dari").fill("1000000");
      await bracket.getByLabel("Sampai (opsional)").fill("2000000");
      await bracket.getByLabel("Tarif", { exact: true }).fill("1");
      await bracket.getByRole("button", { name: "Simpan" }).click();
      await expect(bracket.getByRole("alert")).toHaveText(
        "Lapisan bertumpuk dengan lapisan lain di tabel yang sama.",
      );
      await expectNoA11yViolations(page);
    } finally {
      await adminClient()
        .from("bpjs_rates")
        .delete()
        .eq("program", "jkk")
        .eq("effective_from", from);
    }
  });
});

test.describe("Penggajian (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka penggajian", async ({ page, consoleErrors }) => {
    await page.goto("/portal/gaji");
    await expectNotFound(page, consoleErrors);
  });
});
