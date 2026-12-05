import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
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

async function approvedDeal(marketing: TestUser) {
  const slug = `uji-tagihan-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `T${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: "T",
      number: code,
      code,
      price: 600_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: `Pembeli Tagihan ${randomUUID().slice(0, 6)}`,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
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
      list_price: 600_000_000,
      final_price: 600_000_000,
      payment_method: "kpr",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      spr_status: "disetujui",
      status: "spr",
      spr_number: `SPR/KIS/2026/12/${String(randomInt(1000, 9999))}`,
    })
    .select("id, code")
    .single();
  return { dealId: deal?.id ?? "", code: deal?.code ?? "" };
}

test.describe("Jadwal bayar konsumen", () => {
  test("marketing membuat jadwal KPR, mencatat bayar uang muka, keuangan menerima", async ({
    browser,
  }) => {
    await adminClient().from("sales_settings").update({ dp_min_percent: 10 }).eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "tagihan" });
    const data = await approvedDeal(marketing);
    const page = await login(browser, marketing);
    await page.goto("/portal/crm/booking");
    await page
      .getByRole("listitem", { name: `Booking ${data.code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    await page
      .getByRole("dialog", { name: `Booking ${data.code}` })
      .getByRole("link", { name: "Buka detail booking" })
      .click();
    await expect(page).toHaveURL(`/portal/crm/booking/${data.dealId}`);
    await expect(page.getByText("Jadwal bayar belum dibuat")).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Buat jadwal bayar" }).click();
    const dialog = page.getByRole("dialog", { name: "Buat jadwal bayar" });
    await dialog.getByLabel("Uang muka total, termasuk booking fee (Rp)").fill("20000000");
    await dialog.getByRole("button", { name: "Simpan jadwal" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Uang muka minimal");
    await dialog.getByLabel("Uang muka total, termasuk booking fee (Rp)").fill("60000000");
    await dialog.getByRole("button", { name: "Simpan jadwal" }).click();
    await expect(page.getByText("Jadwal bayar dibuat, 3 tagihan.")).toBeVisible();
    await expect(page.getByRole("listitem", { name: "Tagihan Pencairan KPR bank" })).toBeVisible();

    const dp = page.getByRole("listitem", { name: "Tagihan Uang muka" });
    await dp.getByRole("button", { name: "Catat bayar Uang muka" }).click();
    const pay = page.getByRole("dialog", { name: "Catat bayar Uang muka" });
    await pay.getByLabel("Nominal (Rp)").fill("25000000");
    await pay.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(pay.getByText("Unggah bukti transfer dulu.")).toBeVisible();
    await pay
      .getByLabel("File bukti bayar")
      .setInputFiles({ name: "bukti.pdf", mimeType: "application/pdf", buffer: PDF });
    await pay.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(page.getByText("Bukti bayar terkirim ke keuangan.")).toBeVisible();
    await page.context().close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto(`/portal/crm/booking/${data.dealId}`);
    await finance.getByRole("button", { name: /Terima pembayaran Uang muka/ }).click();
    await finance
      .getByRole("dialog", { name: /Terima pembayaran Uang muka/ })
      .getByRole("button", { name: "Ya, terima" })
      .click();
    await expect(finance.getByText("Pembayaran diterima.")).toBeVisible();
    await expect(
      finance.getByRole("listitem", { name: "Tagihan Uang muka" }).getByText("Dibayar sebagian"),
    ).toBeVisible();
    const { data: schedule } = await adminClient()
      .from("payment_schedules")
      .select("paid_amount, status")
      .eq("deal_id", data.dealId)
      .eq("kind", "uang_muka")
      .single();
    expect(schedule).toEqual({ paid_amount: 25_000_000, status: "sebagian" });
    await financeContext.close();
  });
});
