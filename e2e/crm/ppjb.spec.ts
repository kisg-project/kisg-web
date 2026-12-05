import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const TERMS =
  "Pasal 1. Pihak pertama mengikatkan diri untuk menjual dan pihak kedua mengikatkan diri untuk membeli unit sesuai perjanjian ini.";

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

async function signedSprDeal(marketing: TestUser) {
  const slug = `uji-ppjb-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `J${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: "J",
      number: code,
      code,
      price: 600_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const leadName = `Pembeli PPJB ${randomUUID().slice(0, 6)}`;
  const phone = `+62813${String(randomInt(10_000_000, 99_999_999))}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
      phone,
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
      payment_method: "cash_bertahap",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      status: "spr",
      spr_status: "ditandatangani",
      spr_number: `SPR/KIS/2026/12/${String(randomInt(1000, 9999))}`,
    })
    .select("id, code")
    .single();
  const dealId = deal?.id ?? "";
  await adminClient().from("deal_buyers").insert({
    deal_id: dealId,
    full_name: leadName,
    nik: "3216010101010007",
    address: "Jl. Uji PPJB No. 7, Bekasi",
    phone,
  });
  await adminClient()
    .from("payment_schedules")
    .insert([
      {
        deal_id: dealId,
        seq: 1,
        kind: "booking_fee",
        label: "Booking fee",
        amount: 5_000_000,
        created_by: marketing.id,
      },
      {
        deal_id: dealId,
        seq: 2,
        kind: "angsuran",
        label: "Angsuran 1",
        amount: 595_000_000,
        created_by: marketing.id,
      },
    ]);
  return { dealId, code: deal?.code ?? "" };
}

test.describe("PPJB", () => {
  test("owner mengisi pasal dan penandatangan PPJB dengan validasi", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/booking");
    await page.getByRole("button", { name: "Isi PPJB" }).click();
    const dialog = page.getByRole("dialog", { name: "Isi PPJB" });
    await dialog.getByLabel("Nama penandatangan perusahaan").fill("");
    await dialog.getByLabel("Pasal-pasal PPJB").fill("Terlalu pendek.");
    await dialog.getByRole("button", { name: "Simpan isi PPJB" }).click();
    await expect(dialog.getByText("Isi PPJB minimal 50 karakter.")).toBeVisible();
    await expect(dialog.getByText("Isi nama penandatangan.")).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByLabel("Nama penandatangan perusahaan").fill("Direktur Uji PPJB");
    await dialog.getByLabel("Jabatan penandatangan").fill("Direktur Utama");
    await dialog.getByLabel("Pasal-pasal PPJB").fill(TERMS);
    await dialog.getByRole("button", { name: "Simpan isi PPJB" }).click();
    await expect(page.getByText("Isi PPJB tersimpan.")).toBeVisible();
    const { data } = await adminClient()
      .from("sales_settings")
      .select("ppjb_signer_name, ppjb_signer_title")
      .eq("id", true)
      .single();
    expect(data).toEqual({
      ppjb_signer_name: "Direktur Uji PPJB",
      ppjb_signer_title: "Direktur Utama",
    });
    await context.close();
  });

  test("marketing mengajukan PPJB, owner menyetujui, PDF terunduh, PPJB bermeterai diunggah", async ({
    browser,
  }) => {
    await adminClient()
      .from("sales_settings")
      .update({
        ppjb_terms: TERMS,
        ppjb_signer_name: "Direktur Uji PPJB",
        ppjb_signer_title: "Direktur Utama",
      })
      .eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "ppjb" });
    const data = await signedSprDeal(marketing);

    const page = await login(browser, marketing);
    await page.goto("/portal/crm/booking");
    const card = page.getByRole("listitem", { name: `Booking ${data.code}` });
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const box = page.getByRole("dialog", { name: `Booking ${data.code}` });
    await expect(box.getByText(/PPJB belum dibuat/)).toBeVisible();
    await box.getByRole("button", { name: `Buat PPJB ${data.code}` }).click();
    await page
      .getByRole("dialog", { name: `Buat PPJB ${data.code}?` })
      .getByRole("button", { name: "Ajukan PPJB" })
      .click();
    await expect(page.getByText("PPJB diajukan untuk persetujuan.")).toBeVisible();
    await expect(box.getByText(/PPJB menunggu persetujuan/)).toBeVisible();

    const owner = await createPortalUser({ role: "owner", prefix: "owner-ppjb" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const request = ownerPage.getByRole("listitem", { name: `PPJB ${data.code}` });
    await expect(request).toBeVisible();
    await expectNoA11yViolations(ownerPage);
    await request.getByRole("button", { name: "Setujui" }).click();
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

    const { data: approved } = await adminClient()
      .from("deals")
      .select("status, ppjb_status, ppjb_number")
      .eq("id", data.dealId)
      .single();
    expect(approved?.status).toBe("ppjb");
    expect(approved?.ppjb_status).toBe("disetujui");
    const ppjbNumber = approved?.ppjb_number ?? "";
    expect(ppjbNumber).toMatch(/^PPJB\/KIS\/\d{4}\/\d{2}\/\d{4}$/);

    await page.reload();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const download = page.waitForEvent("download");
    await box.getByRole("button", { name: `Unduh PDF ${ppjbNumber}` }).click();
    expect((await download).suggestedFilename()).toMatch(/^ppjb-kis-.+\.pdf$/);

    await box.getByRole("button", { name: `Unggah ${ppjbNumber} bertanda tangan` }).click();
    const signed = page.getByRole("dialog", { name: `Unggah ${ppjbNumber} bertanda tangan` });
    await signed.getByRole("button", { name: "Simpan PPJB" }).click();
    await expect(signed.getByText("Isi nomor seri e-Meterai.")).toBeVisible();
    await signed.getByLabel("Nomor seri e-Meterai").fill("EMT-2026-0009999");
    await signed.getByLabel("File PPJB bertanda tangan").setInputFiles({
      name: "ppjb-bertanda-tangan.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await signed.getByRole("button", { name: "Simpan PPJB" }).click();
    await expect(page.getByText(`${ppjbNumber} tersimpan dengan e-Meterai.`)).toBeVisible();
    await expect(box.getByRole("link", { name: "Lihat PPJB bermeterai" })).toBeVisible();
    const { data: final } = await adminClient()
      .from("deals")
      .select("ppjb_status, ppjb_meterai_serial, ppjb_signed_path")
      .eq("id", data.dealId)
      .single();
    expect(final?.ppjb_status).toBe("ditandatangani");
    expect(final?.ppjb_meterai_serial).toBe("EMT-2026-0009999");
    expect(final?.ppjb_signed_path).toMatch(new RegExp(`^${data.dealId}/ppjb-.+\\.pdf$`));
    await page.context().close();
  });

  test("PPJB tidak bisa diajukan sebelum SPR bermeterai", async ({ browser }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "ppjb-awal" });
    const data = await signedSprDeal(marketing);
    await adminClient().from("deals").update({ spr_status: "disetujui" }).eq("id", data.dealId);
    const page = await login(browser, marketing);
    await page.goto("/portal/crm/booking");
    await page
      .getByRole("listitem", { name: `Booking ${data.code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    await expect(
      page
        .getByRole("dialog", { name: `Booking ${data.code}` })
        .getByRole("button", { name: /Buat PPJB/ }),
    ).toHaveCount(0);
    await page.context().close();
  });
});
