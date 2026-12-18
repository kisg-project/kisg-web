import type { Browser, Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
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

async function choose(page: Page, scope: Locator, label: string, option: string | RegExp) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await adminClient()
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  return data?.full_name ?? "";
}

async function changeOf(userId: string) {
  const { data, error } = await adminClient()
    .from("employment_changes")
    .select(
      "id, number, kind, status, effective_on, to_position_id, to_base_salary, to_allowance, decided_by, applied_at, cancel_note",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

test.describe("Mutasi dan promosi", () => {
  test("HR mengajukan promosi, owner menyetujui, jabatan, role, dan gaji langsung berubah", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const hr = await createPortalUser({ role: "hr_manager", prefix: "hr-mutasi" });
    const employee = await createPortalUser({ role: "marketing", prefix: "promosi-mutasi" });
    const name = await nameOf(employee.id);
    const { data: target } = await adminClient()
      .from("positions")
      .select("id, title")
      .eq("code", "supervisor_marketing")
      .single();
    expect(target).not.toBeNull();

    const hrPage = await login(browser, hr);
    await hrPage.goto("/portal/mutasi");
    await expect(
      hrPage.getByRole("heading", { level: 1, name: "Mutasi dan promosi" }),
    ).toBeVisible();
    await expectNoA11yViolations(hrPage);
    await expectResponsive(hrPage);

    await hrPage.getByRole("button", { name: "Buat pengajuan" }).click();
    const form = hrPage.getByRole("dialog", { name: "Mutasi, promosi, atau gaji" });
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await choose(hrPage, form, "Karyawan", new RegExp(`^${name},`));
    await expect(form.getByText(/^Saat ini: .*Marketing/)).toBeVisible();
    await choose(hrPage, form, "Jenis", "Promosi");
    await expect(form.getByRole("checkbox", { name: "Jabatan" })).toBeDisabled();
    await form.getByLabel("Berlaku mulai").fill(wibDate(0));
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Pilih jabatan baru.")).toBeVisible();
    await choose(hrPage, form, "Jabatan baru", target?.title ?? "");
    await form.getByRole("checkbox", { name: "Gaji" }).check();
    await form.getByLabel("Gaji pokok baru").fill("6500000");
    await form.getByLabel("Tunjangan tetap baru").fill("750000");
    await form.getByLabel("Alasan").fill("Target penjualan dua kuartal tercapai.");
    await expectNoA11yViolations(hrPage);
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(hrPage.getByText("Draf mutasi dibuat.")).toBeVisible();

    const draft = await changeOf(employee.id);
    expect(draft).toMatchObject({
      kind: "promosi",
      status: "draf",
      to_position_id: target?.id,
      to_base_salary: 6_500_000,
      to_allowance: 750_000,
    });
    const number = draft?.number ?? "";
    expect(number).toMatch(/^SK-\d{4}-\d{4,}$/);

    await hrPage
      .getByRole("listitem", { name: `Mutasi ${number} ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = hrPage.getByRole("dialog", { name: `Mutasi ${number}` });
    await expect(detail.getByRole("table", { name: `Perubahan ${number}` })).toBeVisible();
    await detail.getByRole("button", { name: "Ajukan" }).click();
    await hrPage
      .getByRole("dialog", { name: `Ajukan ${number}?` })
      .getByRole("button", { name: "Ajukan" })
      .click();
    await expect(hrPage.getByText("Mutasi diajukan untuk disetujui.")).toBeVisible();
    expect((await changeOf(employee.id))?.status).toBe("menunggu");
    await hrPage.context().close();

    const owner = await createPortalUser({ role: "owner", prefix: "owner-mutasi" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Mutasi karyawan ${number}` });
    await expect(card.getByText(/^Gaji pokok: .* menjadi Rp\s6\.500\.000$/).first()).toBeVisible();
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

    const applied = await changeOf(employee.id);
    expect(applied).toMatchObject({ status: "berlaku", decided_by: owner.id });
    expect(applied?.applied_at).not.toBeNull();
    const { data: roles } = await adminClient()
      .from("user_roles")
      .select("role, is_primary")
      .eq("user_id", employee.id);
    expect(roles).toEqual([{ role: "marketing_supervisor", is_primary: true }]);
    const { data: holders } = await adminClient()
      .from("position_holders")
      .select("position_id")
      .eq("user_id", employee.id)
      .is("ended_at", null);
    expect(holders).toEqual([{ position_id: target?.id }]);
    const { data: pay } = await adminClient()
      .from("employee_compensation")
      .select("base_salary, fixed_allowance, source")
      .eq("user_id", employee.id)
      .single();
    expect(pay).toEqual({ base_salary: 6_500_000, fixed_allowance: 750_000, source: "mutasi" });
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("href")
          .eq("user_id", employee.id)
          .eq("kind", "mutasi_berlaku")
          .limit(1)
          .maybeSingle();
        return data?.href ?? null;
      })
      .toBe("/portal/akun#mutasi");

    const employeePage = await login(browser, employee);
    await employeePage.goto("/portal/akun");
    const mine = employeePage.getByRole("listitem", { name: `Surat keputusan ${number}` });
    await expect(mine.getByText("Berlaku", { exact: true })).toBeVisible();
    await expectNoA11yViolations(employeePage);
    await mine.getByRole("button").first().click();
    const sk = employeePage.getByRole("dialog", { name: `Surat keputusan ${number}` });
    const download = employeePage.waitForEvent("download");
    await sk.getByRole("button", { name: "Unduh SK" }).click();
    expect((await download).suggestedFilename()).toBe(
      `surat-keputusan-${number.toLowerCase()}.pdf`,
    );
    await employeePage.context().close();
  });

  test("HR membatalkan penyesuaian gaji yang belum diajukan", async ({ browser }) => {
    const hr = await createPortalUser({ role: "hr_manager", prefix: "batal-mutasi" });
    const employee = await createPortalUser({ role: "site_supervisor", prefix: "gaji-mutasi" });
    const name = await nameOf(employee.id);
    const page = await login(browser, hr);
    await page.goto("/portal/mutasi");
    await page.getByRole("button", { name: "Buat pengajuan" }).click();
    const form = page.getByRole("dialog", { name: "Mutasi, promosi, atau gaji" });
    await choose(page, form, "Karyawan", new RegExp(`^${name},`));
    await choose(page, form, "Jenis", "Penyesuaian gaji");
    await expect(form.getByRole("checkbox", { name: "Jabatan" })).toHaveCount(0);
    await form.getByLabel("Berlaku mulai").fill(wibDate(-1));
    await form.getByLabel("Gaji pokok baru").fill("4200000");
    await form.getByLabel("Alasan").fill("x");
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(form.getByText("Tanggal berlaku paling cepat hari ini.")).toBeVisible();
    await expect(form.getByText("Tulis alasan minimal 5 karakter.")).toBeVisible();
    await form.getByLabel("Berlaku mulai").fill(wibDate(7));
    await form.getByLabel("Alasan").fill("Penyesuaian UMK tahun berjalan.");
    await form.getByRole("button", { name: "Simpan draf" }).click();
    await expect(page.getByText("Draf mutasi dibuat.")).toBeVisible();
    const draft = await changeOf(employee.id);
    expect(draft).toMatchObject({
      kind: "penyesuaian_gaji",
      status: "draf",
      effective_on: wibDate(7),
      to_base_salary: 4_200_000,
      to_allowance: 0,
    });
    const number = draft?.number ?? "";

    await page
      .getByRole("listitem", { name: `Mutasi ${number} ${name}` })
      .getByRole("button")
      .first()
      .click();
    await page
      .getByRole("dialog", { name: `Mutasi ${number}` })
      .getByRole("button", { name: "Batalkan" })
      .click();
    const cancel = page.getByRole("dialog", { name: `Batalkan ${number}?` });
    await cancel.getByRole("button", { name: "Ya, batalkan" }).click();
    await expect(cancel.getByText("Tulis alasan pembatalan minimal 5 karakter.")).toBeVisible();
    await cancel.getByLabel("Alasan pembatalan").fill("Menunggu hasil penilaian kinerja.");
    await cancel.getByRole("button", { name: "Ya, batalkan" }).click();
    await expect(page.getByText("Mutasi dibatalkan.")).toBeVisible();
    expect(await changeOf(employee.id)).toMatchObject({
      status: "dibatalkan",
      cancel_note: "Menunggu hasil penilaian kinerja.",
    });
    await page.getByRole("button", { name: /^Riwayat/ }).click();
    await expect(page.getByRole("listitem", { name: `Mutasi ${number} ${name}` })).toBeVisible();
    await page.context().close();
  });

  test("keuangan hanya melihat daftar mutasi", async ({ browser }) => {
    const finance = await createPortalUser({ role: "finance", prefix: "keuangan-mutasi" });
    const page = await login(browser, finance);
    await page.goto("/portal/mutasi");
    await expect(page.getByRole("heading", { level: 1, name: "Mutasi dan promosi" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Buat pengajuan" })).toHaveCount(0);
    await page.context().close();
  });
});

test.describe("Mutasi dan promosi (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka daftar mutasi", async ({ page, consoleErrors }) => {
    await page.goto("/portal/mutasi");
    await expectNotFound(page, consoleErrors);
  });
});
