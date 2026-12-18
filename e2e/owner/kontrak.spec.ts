import { randomUUID } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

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

async function choose(page: Page, scope: Locator, label: string, option: string | RegExp) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function contractOf(userId: string) {
  const { data, error } = await adminClient()
    .from("employment_contracts")
    .select(
      "id, number, status, employment_status, base_salary, fixed_allowance, ends_on, clauses, decided_by, employee_stamp_id, employee_note, meterai_serial, document_id",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await adminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  return data?.full_name ?? "";
}

async function seedApproved(userId: string) {
  const number = `PK-2099-${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
  const { data, error } = await adminClient()
    .from("employment_contracts")
    .insert({
      number,
      user_id: userId,
      employment_status: "kontrak",
      position_name: "Staf uji",
      starts_on: wibDate(30),
      ends_on: wibDate(390),
      base_salary: 4_000_000,
      title: "Perjanjian kerja waktu tertentu",
      clauses: [{ title: "Masa kerja", body: "Kontrak berlaku sesuai tanggal di atas." }],
      status: "disetujui",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, number };
}

test.describe("Kontrak kerja", () => {
  test("HR membuat kontrak, owner menyetujui, karyawan tanda tangan, HR unggah bermeterai", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hr = await createPortalUser({ role: "hr_manager", prefix: "hr-kontrak" });
    const employee = await createPortalUser({ role: "marketing", prefix: "karyawan-kontrak" });
    const name = await nameOf(employee.id);
    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/kontrak");
    await expect(hrPage.getByRole("heading", { level: 1, name: "Kontrak kerja" })).toBeVisible();
    await expectNoA11yViolations(hrPage);
    await expectResponsive(hrPage);

    await hrPage.getByRole("button", { name: "Buat kontrak", exact: true }).click();
    const form = hrPage.getByRole("dialog", { name: "Buat kontrak kerja" });
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await choose(hrPage, form, "Karyawan", new RegExp(`^${name},`));
    await choose(hrPage, form, "Status kerja", "Kontrak");
    await form.getByLabel("Jabatan").fill("Staf marketing");
    await form.getByLabel("Mulai").fill(wibDate(0));
    await form.getByLabel("Berakhir", { exact: true }).fill(wibDate(365 * 5 + 2));
    await form.getByLabel("Gaji pokok per bulan").fill("5000000");
    await form.getByLabel("Tunjangan tetap per bulan").fill("750000");
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Kontrak waktu tertentu paling lama 5 tahun.")).toBeVisible();
    await form.getByLabel("Berakhir", { exact: true }).fill(wibDate(364));
    await expectNoA11yViolations(hrPage);
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(hrPage.getByText("Draf kontrak dibuat.")).toBeVisible();

    const draft = await contractOf(employee.id);
    expect(draft).toMatchObject({
      status: "draf",
      employment_status: "kontrak",
      base_salary: 5_000_000,
      fixed_allowance: 750_000,
      ends_on: wibDate(364),
    });
    expect(Array.isArray(draft?.clauses) && draft.clauses.length > 0).toBe(true);
    const number = draft?.number ?? "";

    await hrPage
      .getByRole("listitem", { name: `Kontrak ${number} ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = hrPage.getByRole("dialog", { name: `Kontrak ${number}` });
    await expect(detail.getByRole("list", { name: `Pasal kontrak ${number}` })).toBeVisible();
    await detail.getByRole("button", { name: "Ajukan" }).click();
    await hrPage
      .getByRole("dialog", { name: `Ajukan kontrak ${number}?` })
      .getByRole("button", { name: "Ajukan" })
      .click();
    await expect(hrPage.getByText("Kontrak diajukan untuk disetujui.")).toBeVisible();
    expect((await contractOf(employee.id))?.status).toBe("menunggu");

    const owner = await createPortalUser({ role: "owner", prefix: "owner-kontrak" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Kontrak kerja ${number}` });
    await expect(card.getByText("Gaji Rp 5.000.000, tunjangan Rp 750.000").first()).toBeVisible();
    await expectNoA11yViolations(ownerPage);
    await card.getByRole("button", { name: "Setujui" }).click();
    await ownerPage
      .getByRole("dialog", { name: "Setujui pengajuan" })
      .getByRole("button", { name: "Setujui" })
      .click();
    await ownerPage
      .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(ownerPage.getByText("Pengajuan disetujui.")).toBeVisible();
    await ownerPage.context().close();
    const approved = await contractOf(employee.id);
    expect(approved).toMatchObject({ status: "disetujui", decided_by: owner.id });

    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("href")
          .eq("user_id", employee.id)
          .eq("kind", "kontrak_kerja_tanda_tangan")
          .limit(1)
          .maybeSingle();
        return data?.href ?? null;
      })
      .toBe("/portal/akun#kontrak");

    const employeePage = await login(browser, employee, true);
    await employeePage.goto("/portal/akun");
    const mine = employeePage.getByRole("listitem", { name: `Kontrak ${number}` });
    await expect(mine.getByText("Perlu tanda tangan")).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await mine.getByRole("button").first().click();
    const sign = employeePage.getByRole("dialog", { name: `Kontrak ${number}` });
    await sign.getByRole("button", { name: "Tanda tangani" }).click();
    await employeePage
      .getByRole("dialog", { name: `Tanda tangani kontrak ${number}` })
      .getByRole("button", { name: "Tanda tangani" })
      .click();
    await employeePage
      .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(
      employeePage.getByText("Kontrak ditandatangani. HR akan menyiapkan salinan bermeterai."),
    ).toBeVisible();
    await employeePage.context().close();
    const signed = await contractOf(employee.id);
    expect(signed?.status).toBe("ditandatangani");
    expect(signed?.employee_stamp_id).not.toBeNull();

    await hrPage.reload();
    await hrPage
      .getByRole("listitem", { name: `Kontrak ${number} ${name}` })
      .getByRole("button")
      .first()
      .click();
    await hrPage
      .getByRole("dialog", { name: `Kontrak ${number}` })
      .getByRole("button", { name: "Unggah bermeterai" })
      .click();
    const seal = hrPage.getByRole("dialog", { name: `Unggah kontrak ${number} bermeterai` });
    await seal.getByRole("button", { name: "Simpan" }).click();
    await expect(seal.getByText("Isi nomor seri meterai.")).toBeVisible();
    await expect(seal.getByText("Pilih PDF kontrak bermeterai.")).toBeVisible();
    await seal.getByLabel("Nomor seri meterai").fill("10000ABCDE123456");
    await seal
      .getByLabel("File kontrak bermeterai")
      .setInputFiles({ name: "kontrak.pdf", mimeType: "application/pdf", buffer: PDF });
    await seal.getByRole("button", { name: "Simpan" }).click();
    await expect(hrPage.getByText(`Kontrak ${number} berlaku.`)).toBeVisible();

    const sealed = await contractOf(employee.id);
    expect(sealed).toMatchObject({ status: "berlaku", meterai_serial: "10000ABCDE123456" });
    const { data: document } = await adminClient()
      .from("employee_documents")
      .select("kind, user_id")
      .eq("id", sealed?.document_id ?? "")
      .single();
    expect(document).toEqual({ kind: "kontrak_kerja", user_id: employee.id });
    const { data: profile } = await adminClient()
      .from("employee_profiles")
      .select("employment_status, ends_on")
      .eq("user_id", employee.id)
      .single();
    expect(profile).toEqual({ employment_status: "kontrak", ends_on: wibDate(364) });
    await hrPage.getByRole("button", { name: /^Berlaku/ }).click();
    await expect(hrPage.getByRole("listitem", { name: `Kontrak ${number} ${name}` })).toBeVisible();
    await hrPage.context().close();
  });

  test("karyawan minta perbaikan kontrak, kontrak kembali ke HR", async ({ browser }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "perbaikan-kontrak" });
    const seeded = await seedApproved(employee.id);
    const page = await login(browser, employee);
    await page.goto("/portal/akun");
    await page
      .getByRole("listitem", { name: `Kontrak ${seeded.number}` })
      .getByRole("button")
      .first()
      .click();
    await page
      .getByRole("dialog", { name: `Kontrak ${seeded.number}` })
      .getByRole("button", { name: "Minta perbaikan" })
      .click();
    const decline = page.getByRole("dialog", { name: "Minta perbaikan" });
    await decline.getByRole("button", { name: "Kirim ke HR" }).click();
    await expect(
      decline.getByText("Tulis bagian yang perlu diperbaiki, minimal 5 karakter."),
    ).toBeVisible();
    await decline.getByLabel("Yang perlu diperbaiki").fill("Jabatan saya seharusnya staf senior.");
    await decline.getByRole("button", { name: "Kirim ke HR" }).click();
    await expect(page.getByText("Catatan dikirim ke HR.")).toBeVisible();
    const { data } = await adminClient()
      .from("employment_contracts")
      .select("status, employee_note")
      .eq("id", seeded.id)
      .single();
    expect(data).toEqual({
      status: "ditolak",
      employee_note: "Jabatan saya seharusnya staf senior.",
    });
    await page.context().close();
  });

  test("manajer HR mengubah template kontrak harian", async ({ browser }) => {
    const hr = await createPortalUser({ role: "hr_manager", prefix: "template-kontrak" });
    const page = await login(browser, hr);
    await page.goto("/portal/kontrak");
    await page.getByRole("button", { name: "Atur template" }).click();
    const dialog = page.getByRole("dialog", { name: "Template kontrak" });
    await dialog.getByRole("button", { name: "Harian", exact: true }).click();
    await dialog.getByLabel("Judul perjanjian").fill("x");
    await dialog.getByRole("button", { name: "Simpan template" }).click();
    await expect(dialog.getByText("Isi judul minimal 5 karakter.")).toBeVisible();
    const title = `Perjanjian kerja harian ${randomUUID().slice(0, 6)}`;
    await dialog.getByLabel("Judul perjanjian").fill(title);
    const body = dialog.getByLabel("Isi pasal 1");
    const original = await body.inputValue();
    await body.fill(`${original} Bonus {bonus}.`);
    await expect(dialog.getByText("Isian tidak dikenal: {bonus}")).toBeVisible();
    await body.fill(original);
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan template" }).click();
    await expect(page.getByText("Template harian disimpan.")).toBeVisible();
    const { data } = await adminClient()
      .from("employment_contract_templates")
      .select("title, updated_by")
      .eq("employment_status", "harian")
      .single();
    expect(data).toEqual({ title, updated_by: hr.id });
    await page.context().close();
  });

  test("staf HR tidak bisa mengubah template dan keuangan hanya melihat", async ({ browser }) => {
    const staff = await createPortalUser({ role: "hr_staff", prefix: "staf-kontrak" });
    const staffPage = await login(browser, staff);
    await staffPage.goto("/portal/kontrak");
    await expect(
      staffPage.getByRole("button", { name: "Buat kontrak", exact: true }),
    ).toBeVisible();
    await expect(staffPage.getByRole("button", { name: "Atur template" })).toHaveCount(0);
    await staffPage.context().close();

    const finance = await createPortalUser({ role: "finance", prefix: "keuangan-kontrak" });
    const financePage = await login(browser, finance);
    await financePage.goto("/portal/kontrak");
    await expect(
      financePage.getByRole("heading", { level: 1, name: "Kontrak kerja" }),
    ).toBeVisible();
    await expect(
      financePage.getByRole("button", { name: "Buat kontrak", exact: true }),
    ).toHaveCount(0);
    await financePage.context().close();
  });
});

test.describe("Kontrak kerja (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka daftar kontrak", async ({ page, consoleErrors }) => {
    await page.goto("/portal/kontrak");
    await expectNotFound(page, consoleErrors);
  });
});
