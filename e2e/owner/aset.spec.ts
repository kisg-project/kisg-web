import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PHOTO = path.join(process.cwd(), "e2e", "fixtures", "files", "exif-gps-rotated.jpg");

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function openAsset(page: Page, name: string) {
  await page.getByLabel("Cari aset").fill(name);
  await page
    .getByRole("listitem", { name: new RegExp(`${name}$`) })
    .getByRole("button", { name: /^Lihat detail/ })
    .click();
  return page.getByRole("dialog", { name: new RegExp(`^AST-\\d{4}-\\d{4} ${name}$`) });
}

async function assetRow(name: string) {
  const { data, error } = await adminClient()
    .from("assets")
    .select("id, code, status, condition, photo_path, disposal_kind, disposal_value")
    .eq("name", name)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

test.describe("Aset (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("aset dicatat, diserahkan, dikonfirmasi pemegang, dikembalikan, diperbaiki, lalu dilepas", async ({
    page,
    browser,
  }) => {
    test.setTimeout(150_000);
    const name = `Laptop uji ${randomUUID().slice(0, 6)}`;
    const holder = await createPortalUser({ role: "site_manager", prefix: "pemegang" });

    await page.goto("/portal/aset");
    await expect(page.getByRole("heading", { level: 1, name: "Aset" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Tambah aset" }).click();
    let form = page.getByRole("form", { name: "Tambah aset" });
    await form.getByRole("button", { name: "Simpan aset" }).click();
    await expect(form.getByText("Isi nama aset.")).toBeVisible();
    await expect(form.getByText("Pilih kategori.")).toBeVisible();
    await form.getByLabel("Nama aset").fill(name);
    await choose(page, form, "Kategori", "Kendaraan");
    await form.getByLabel("Tanggal beli").fill("2026-01-10");
    await form.getByLabel("Harga beli").fill("12000000");
    await form.getByLabel("Nilai sisa").fill("0");
    await form.getByRole("button", { name: "Simpan aset" }).click();
    await expect(form.getByText("Isi nomor polisi kendaraan.")).toBeVisible();
    await choose(page, form, "Kategori", "Laptop");
    await form.getByLabel("Merek (opsional)").fill("Lenovo");
    await form.getByLabel("Nomor seri (opsional)").fill("SN-E2E-1");
    await form.getByLabel("Foto aset").setInputFiles(PHOTO);
    await form.getByRole("button", { name: "Simpan aset" }).click();
    await expect(page.getByText("Aset dicatat.")).toBeVisible();

    let row = await assetRow(name);
    expect(row.status).toBe("tersedia");
    expect(row.code).toMatch(/^AST-\d{4}-\d{4}$/);
    expect(row.photo_path).toMatch(/\.(webp|jpg)$/);
    const { data: stored } = await adminClient()
      .storage.from("asset-photos")
      .download(row.photo_path ?? "");
    expect(stored?.size ?? Infinity).toBeLessThan(300 * 1024);

    let detail = await openAsset(page, name);
    await expect(detail.getByRole("img", { name: `Foto ${name}` })).toBeVisible();
    await detail.getByRole("button", { name: "Jadwal penyusutan" }).click();
    const schedule = page.getByRole("dialog", { name: `Jadwal penyusutan ${row.code}` });
    await expect(schedule.getByRole("row")).toHaveCount(49);
    await expect(schedule.getByText(/Rp\s?250\.000/).first()).toBeVisible();
    await schedule.getByRole("button", { name: "Tutup" }).click();

    await detail.getByRole("button", { name: "Serahkan" }).click();
    form = page.getByRole("form", { name: `Serahkan ${row.code}` });
    await form.getByRole("button", { name: "Serahkan" }).click();
    await expect(form.getByText("Pilih karyawan penerima.")).toBeVisible();
    await choose(page, form, "Penerima", holder.fullName);
    await form.getByLabel("Kelengkapan dan catatan").fill("Dengan charger dan tas");
    await form.getByRole("button", { name: "Serahkan" }).click();
    await expect(page.getByText("Aset diserahkan. Penerima diminta konfirmasi.")).toBeVisible();

    const { data: assignment } = await adminClient()
      .from("asset_assignments")
      .select("id, number, acknowledged_at")
      .eq("asset_id", row.id)
      .single();
    expect(assignment?.number).toMatch(/^BAST-\d{4}-\d{4}$/);
    expect(assignment?.acknowledged_at).toBeNull();
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("href")
          .eq("user_id", holder.id)
          .eq("kind", "aset_diserahkan")
          .maybeSingle();
        return data?.href ?? null;
      })
      .toBe("/portal/akun#aset");

    const holderContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const holderPage = await holderContext.newPage();
    await holderPage.goto("/portal/login");
    await loginViaForm(holderPage, holder);
    await expect(holderPage).not.toHaveURL(/\/login/);
    await holderPage.goto("/portal/akun#aset");
    const held = holderPage.getByRole("list", { name: "Aset yang dipegang" });
    await held
      .getByRole("listitem", { name: `${row.code} ${name}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const heldDetail = holderPage.getByRole("dialog", { name: `${row.code} ${name}` });
    await heldDetail.getByRole("button", { name: "Konfirmasi terima" }).click();
    await holderPage.getByRole("button", { name: "Ya, sudah diterima" }).click();
    await expect(holderPage.getByText("Terima aset dikonfirmasi.")).toBeVisible();
    await holderPage.goto("/portal/aset");
    await expectNotFound(holderPage, []);
    await holderContext.close();

    const { data: acknowledged } = await adminClient()
      .from("asset_assignments")
      .select("acknowledged_at")
      .eq("id", assignment?.id ?? "")
      .single();
    expect(acknowledged?.acknowledged_at).not.toBeNull();

    await page.reload();
    detail = await openAsset(page, name);
    const download = page.waitForEvent("download");
    await detail.getByRole("button", { name: /Unduh berita acara/ }).click();
    expect((await download).suggestedFilename()).toBe(
      `berita-acara-${(assignment?.number ?? "").toLowerCase()}.pdf`,
    );
    await detail.getByRole("button", { name: "Terima kembali" }).click();
    form = page.getByRole("form", { name: `Terima kembali ${row.code}` });
    await choose(page, form, "Kondisi saat diterima", "Perlu perbaikan");
    await form.getByRole("button", { name: "Terima aset" }).click();
    await expect(page.getByText("Aset diterima kembali.")).toBeVisible();
    row = await assetRow(name);
    expect(row.status).toBe("perbaikan");
    expect(row.condition).toBe("perlu_perbaikan");

    await expect(detail.getByText("Sudah kembali")).toBeVisible();
    await detail.getByRole("button", { name: "Selesai perbaikan" }).click();
    await page.getByRole("button", { name: "Ya, selesai" }).click();
    await expect(page.getByText("Aset kembali tersedia.")).toBeVisible();
    row = await assetRow(name);
    expect(row).toMatchObject({ status: "tersedia", condition: "baik" });

    await detail.getByRole("button", { name: "Lepas aset" }).click();
    form = page.getByRole("form", { name: `Lepas aset ${row.code}` });
    await choose(page, form, "Cara pelepasan", "Dijual");
    await form.getByLabel("Alasan pelepasan").fill("Diganti laptop baru");
    await form.getByRole("button", { name: "Lepas aset" }).click();
    await expect(form.getByText("Isi nilai jual aset.")).toBeVisible();
    await form.getByLabel("Nilai jual").fill("4000000");
    await form.getByRole("button", { name: "Lepas aset" }).click();
    await expect(page.getByText("Aset dilepas.")).toBeVisible();
    row = await assetRow(name);
    expect(row).toMatchObject({
      status: "dilepas",
      disposal_kind: "dijual",
      disposal_value: 4_000_000,
    });
  });

  test("aset yang salah dicatat bisa dihapus selama belum pernah diserahkan", async ({ page }) => {
    const name = `Meja uji ${randomUUID().slice(0, 6)}`;

    await page.goto("/portal/aset");
    await page.getByRole("button", { name: "Tambah aset" }).click();
    const form = page.getByRole("form", { name: "Tambah aset" });
    await form.getByLabel("Nama aset").fill(name);
    await choose(page, form, "Kategori", "Furnitur");
    await form.getByLabel("Tanggal beli").fill("2026-06-01");
    await form.getByLabel("Harga beli").fill("1500000");
    await form.getByRole("button", { name: "Simpan aset" }).click();
    await expect(page.getByText("Aset dicatat.")).toBeVisible();
    const detail = await openAsset(page, name);
    await detail.getByRole("button", { name: "Hapus" }).click();
    await page.getByRole("button", { name: "Ya, hapus" }).click();
    await expect(page.getByText("Aset dihapus.")).toBeVisible();
    const { data } = await adminClient()
      .from("assets")
      .select("deleted_at")
      .eq("name", name)
      .single();
    expect(data?.deleted_at).not.toBeNull();
    await expect(page.getByRole("listitem", { name: new RegExp(`${name}$`) })).toHaveCount(0);
  });
});

test.describe("Aset (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka daftar aset dan unggah foto", async ({
    page,
    consoleErrors,
  }) => {
    await page.goto("/portal/aset");
    await expectNotFound(page, consoleErrors);
    const response = await page.request.post("/portal/aset/foto", {
      multipart: {
        file: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff]) },
      },
    });
    expect(response.status()).toBe(403);
    await page.goto("/portal/akun");
    await expect(page.getByRole("heading", { name: "Aset yang saya pegang" })).toBeVisible();
    await expect(page.getByText("Anda tidak sedang memegang aset perusahaan.")).toBeVisible();
  });
});
