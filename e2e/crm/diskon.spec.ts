import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const LIMITS = { discount_max_marketing: 1, discount_max_manager: 3 };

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

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

async function seed(marketing: TestUser) {
  const slug = `uji-diskon-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const block = `D${String(randomInt(100, 999))}`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block,
      number: "1",
      code: `${block}-1`,
      price: 500_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: `Pembeli Diskon ${randomUUID().slice(0, 6)}`,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
      stage: "booking_fee",
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  const { data: deal } = await adminClient()
    .from("deals")
    .insert({
      lead_id: lead?.id ?? "",
      unit_id: unit?.id ?? "",
      project_id: project?.id ?? "",
      marketing_id: marketing.id,
      list_price: 500_000_000,
      final_price: 500_000_000,
      payment_method: "kpr",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      status: "booking",
    })
    .select("id, code")
    .single();
  const promoName = `Promo Uji ${randomUUID().slice(0, 6)}`;
  await adminClient()
    .from("sales_promos")
    .insert({
      name: promoName,
      kind: "nominal",
      amount: 3_000_000,
      project_id: project?.id ?? "",
      starts_on: wibDate(-1),
      ends_on: wibDate(30),
    });
  return { dealId: deal?.id ?? "", code: deal?.code ?? "", promoName };
}

test.describe("Diskon dan promo", () => {
  test("owner mengatur batas diskon dan membuat promo", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/promo");
    await expect(page.getByRole("heading", { level: 1, name: "Promo" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Batas diskon" }).click();
    const limits = page.getByRole("dialog", { name: "Batas diskon" });
    await limits.getByLabel("Batas marketing (%)").fill("120");
    await limits.getByRole("button", { name: "Simpan batas" }).click();
    await expect(limits.getByText("Batas diskon antara 0 dan 100 persen.")).toBeVisible();
    await limits.getByLabel("Batas marketing (%)").fill("1");
    await limits.getByLabel("Batas manajer marketing (%)").fill("3");
    await limits.getByRole("button", { name: "Simpan batas" }).click();
    await expect(page.getByText("Batas diskon tersimpan.")).toBeVisible();

    await page.getByRole("button", { name: "Tambah promo" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Tambah promo" });
    await dialog.getByRole("button", { name: "Simpan promo" }).click();
    await expect(dialog.getByText("Isi nama promo.")).toBeVisible();
    const name = `Promo Akhir Tahun ${randomUUID().slice(0, 6)}`;
    await dialog.getByLabel("Nama promo").fill(name);
    await dialog.getByRole("combobox", { name: "Jenis potongan" }).click();
    await page.getByRole("option", { name: "Persen harga" }).click();
    await dialog.getByLabel("Potongan (%)").fill("2");
    await dialog.getByRole("button", { name: "Simpan promo" }).click();
    await expect(page.getByText("Promo ditambahkan.")).toBeVisible();

    const card = page.getByRole("listitem", { name: `Promo ${name}` });
    await expect(card.getByText("Berlaku")).toBeVisible();
    const { data: settings } = await adminClient()
      .from("sales_settings")
      .select("discount_max_marketing, discount_max_manager")
      .eq("id", true)
      .single();
    expect(settings).toEqual(LIMITS);
    const { data: promo } = await adminClient()
      .from("sales_promos")
      .select("kind, percent, amount, project_id, is_active")
      .eq("name", name)
      .single();
    expect(promo).toEqual({
      kind: "persen",
      percent: 2,
      amount: null,
      project_id: null,
      is_active: true,
    });

    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const detail = page.getByRole("dialog", { name: `Promo ${name}` });
    await detail.getByRole("button", { name: `Ubah promo ${name}` }).click();
    const edit = page.getByRole("dialog", { name: `Ubah promo ${name}` });
    await edit.getByLabel("Promo aktif").click();
    await edit.getByRole("button", { name: "Simpan promo" }).click();
    await expect(page.getByText("Promo diperbarui.")).toBeVisible();
    await detail.getByRole("button", { name: "Tutup" }).click();
    await expect(card.getByText("Nonaktif")).toBeVisible();
    await context.close();
  });

  test("marketing memberi diskon dalam batas, di atas batas disetujui owner, lalu memakai promo", async ({
    browser,
  }) => {
    await adminClient().from("sales_settings").update(LIMITS).eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "diskon" });
    const data = await seed(marketing);

    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Diskon dan promo" });
    const open = () => section.getByRole("button", { name: `Ajukan diskon ${data.code}` }).click();
    const dialog = page.getByRole("dialog", { name: `Ajukan diskon ${data.code}` });
    await expect(
      section.getByText(
        "Diskon hanya bisa diajukan sebelum SPR disetujui dan jadwal bayar dibuat.",
      ),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await open();
    await dialog.getByRole("button", { name: "Ajukan diskon" }).click();
    await expect(dialog.getByText("Isi nominal diskon atau pilih promo.")).toBeVisible();
    await expect(dialog.getByText("Tulis alasan diskon, minimal 10 huruf.")).toBeVisible();
    await dialog.getByLabel("Nominal diskon (Rp)").fill("2000000");
    await dialog.getByLabel("Alasan").fill("Konsumen membayar booking fee lebih awal.");
    await dialog.getByRole("button", { name: "Ajukan diskon" }).click();
    await expect(page.getByText("Diskon Rp 2.000.000 berlaku.")).toBeVisible();
    await expect(
      section.getByRole("listitem", { name: "Diskon Rp 2.000.000" }).getByText("Berlaku"),
    ).toBeVisible();

    await open();
    await dialog.getByLabel("Nominal diskon (Rp)").fill("10000000");
    await dialog.getByLabel("Alasan").fill("Konsumen membawa dua calon pembeli lain.");
    await dialog.getByRole("button", { name: "Ajukan diskon" }).click();
    await expect(page.getByText("Diskon diajukan untuk persetujuan.")).toBeVisible();
    await expect(
      section
        .getByRole("listitem", { name: "Diskon Rp 10.000.000" })
        .getByText("Menunggu persetujuan"),
    ).toBeVisible();
    await expect(section.getByRole("button", { name: `Ajukan diskon ${data.code}` })).toHaveCount(
      0,
    );

    const owner = await createPortalUser({ role: "owner", prefix: "owner-diskon" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Diskon ${data.code}` });
    await expect(card.getByText(/total Rp 12\.000\.000 dari harga Rp 500\.000\.000/)).toBeVisible();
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

    await page.reload();
    await open();
    await dialog.getByRole("combobox", { name: "Jenis diskon" }).click();
    await page.getByRole("option", { name: `${data.promoName}, Rp 3.000.000` }).click();
    await expect(dialog.getByLabel("Nominal diskon (Rp)")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Ajukan diskon" }).click();
    await expect(page.getByText("Diskon Rp 3.000.000 berlaku.")).toBeVisible();

    const { data: deal } = await adminClient()
      .from("deals")
      .select("discount, final_price")
      .eq("id", data.dealId)
      .single();
    expect(deal).toEqual({ discount: 15_000_000, final_price: 485_000_000 });
    const { data: requests } = await adminClient()
      .from("discount_requests")
      .select("amount, status, auto_approved")
      .eq("deal_id", data.dealId)
      .order("created_at");
    expect(requests).toEqual([
      { amount: 2_000_000, status: "disetujui", auto_approved: true },
      { amount: 10_000_000, status: "disetujui", auto_approved: false },
      { amount: 3_000_000, status: "disetujui", auto_approved: true },
    ]);
    await page.context().close();
  });
});
