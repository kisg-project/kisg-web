import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const RULES = {
  cancel_fee_forfeit: true,
  cancel_penalty_booking: 0,
  cancel_penalty_spr: 10,
  cancel_penalty_ppjb: 25,
};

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

async function sprDeal(marketing: TestUser) {
  const slug = `uji-batal-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `V${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: "V",
      number: code,
      code,
      price: 500_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: `Pembeli Batal ${randomUUID().slice(0, 6)}`,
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
      payment_method: "cash_bertahap",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      status: "spr",
      spr_status: "disetujui",
    })
    .select("id, code")
    .single();
  const dealId = deal?.id ?? "";
  const { data: schedule } = await adminClient()
    .from("payment_schedules")
    .insert({
      deal_id: dealId,
      seq: 1,
      kind: "angsuran",
      label: "Angsuran 1",
      amount: 100_000_000,
      paid_amount: 50_000_000,
      status: "sebagian",
      created_by: marketing.id,
    })
    .select("id")
    .single();
  await adminClient()
    .from("customer_payments")
    .insert({
      schedule_id: schedule?.id ?? "",
      deal_id: dealId,
      amount: 50_000_000,
      paid_on: new Date().toISOString().slice(0, 10),
      proof_path: `${dealId}/bayar-uji.pdf`,
      status: "diterima",
    });
  return { dealId, code: deal?.code ?? "", unitId: unit?.id ?? "" };
}

test.describe("Pembatalan booking", () => {
  test("owner mengisi aturan pembatalan dengan validasi", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/booking");
    await page.getByRole("button", { name: "Aturan pembatalan" }).click();
    const dialog = page.getByRole("dialog", { name: "Aturan pembatalan" });
    await dialog.getByLabel("Penalti tahap booking (%)").fill("0");
    await dialog.getByLabel("Penalti tahap SPR (%)").fill("150");
    await dialog.getByLabel("Penalti tahap PPJB (%)").fill("25");
    await dialog.getByRole("button", { name: "Simpan aturan" }).click();
    await expect(dialog.getByText("Penalti antara 0 dan 100 persen.")).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByLabel("Booking fee hangus saat batal").check();
    await dialog.getByLabel("Penalti tahap SPR (%)").fill("10");
    await dialog.getByRole("button", { name: "Simpan aturan" }).click();
    await expect(page.getByText("Aturan pembatalan tersimpan.")).toBeVisible();
    const { data } = await adminClient()
      .from("sales_settings")
      .select("cancel_fee_forfeit, cancel_penalty_booking, cancel_penalty_spr, cancel_penalty_ppjb")
      .eq("id", true)
      .single();
    expect(data).toEqual(RULES);
    await context.close();
  });

  test("marketing mengajukan, owner menyetujui, unit tersedia, keuangan mencatat refund", async ({
    browser,
  }) => {
    await adminClient().from("sales_settings").update(RULES).eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "batal" });
    const data = await sprDeal(marketing);

    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Pembatalan" });
    await section.getByRole("button", { name: `Ajukan pembatalan ${data.code}` }).click();
    const dialog = page.getByRole("dialog", { name: `Ajukan pembatalan ${data.code}` });
    await dialog.getByLabel("Alasan pembatalan").fill("Pendek");
    await dialog.getByRole("button", { name: "Ajukan pembatalan" }).click();
    await expect(dialog.getByText("Tulis alasan pembatalan, minimal 10 huruf.")).toBeVisible();
    await dialog.getByLabel("Alasan pembatalan").fill("Konsumen dipindah kerja ke luar kota.");
    await dialog.getByRole("button", { name: "Ajukan pembatalan" }).click();
    await expect(page.getByText("Pembatalan diajukan untuk persetujuan.")).toBeVisible();
    const request = section
      .getByRole("list", { name: "Pengajuan pembatalan" })
      .getByRole("listitem");
    await expect(request.getByText("Menunggu persetujuan")).toBeVisible();
    await expect(request.getByText("Rp 45.000.000")).toBeVisible();
    await expectNoA11yViolations(page);
    await page.context().close();

    const owner = await createPortalUser({ role: "owner", prefix: "owner-batal" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Pembatalan ${data.code}` });
    await expect(card).toBeVisible();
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

    const [{ data: deal }, { data: unit }] = await Promise.all([
      adminClient().from("deals").select("status").eq("id", data.dealId).single(),
      adminClient().from("units").select("status").eq("id", data.unitId).single(),
    ]);
    expect(deal?.status).toBe("batal");
    expect(unit?.status).toBe("tersedia");

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto(`/portal/crm/booking/${data.dealId}`);
    const financeSection = finance.getByRole("region", { name: "Pembatalan" });
    await financeSection.getByRole("button", { name: "Catat refund" }).click();
    const refund = finance.getByRole("dialog", { name: "Catat refund" });
    await refund.getByRole("button", { name: "Simpan refund" }).click();
    await expect(refund.getByText("Unggah bukti transfer refund dulu.")).toBeVisible();
    await refund
      .getByLabel("File bukti refund")
      .setInputFiles({ name: "refund.pdf", mimeType: "application/pdf", buffer: PDF });
    await refund.getByRole("button", { name: "Simpan refund" }).click();
    await expect(finance.getByText("Refund tercatat.")).toBeVisible();
    await expect(financeSection.getByRole("link", { name: "Lihat bukti refund" })).toBeVisible();
    await financeContext.close();

    const { data: paid } = await adminClient()
      .from("cancellation_requests")
      .select("refund_amount, refund_paid_on, refund_proof_path")
      .eq("deal_id", data.dealId)
      .single();
    expect(paid?.refund_amount).toBe(45_000_000);
    expect(paid?.refund_paid_on).not.toBeNull();
    expect(paid?.refund_proof_path).toMatch(new RegExp(`^${data.dealId}/refund-.+\\.pdf$`));
  });
});
