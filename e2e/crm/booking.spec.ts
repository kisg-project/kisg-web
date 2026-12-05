import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function seed(owner: TestUser) {
  const slug = `uji-booking-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `K${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: code.split("-")[0] ?? "K",
      number: "1",
      code,
      price: 650_000_000,
    })
    .select("id")
    .single();
  const leadName = `Pembeli ${randomUUID().slice(0, 6)}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: owner.id,
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  return {
    projectId: project?.id ?? "",
    unitId: unit?.id ?? "",
    unitCode: code,
    leadId: lead?.id ?? "",
    leadName,
  };
}

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

test.describe("Booking unit", () => {
  test("marketing booking unit, mengirim bukti, keuangan menerima booking fee", async ({
    browser,
  }) => {
    await adminClient()
      .from("unit_settings")
      .update({ booking_fee: 5_000_000, booking_proof_hours: 24 })
      .eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "booking" });
    const data = await seed(marketing);
    const page = await login(browser, marketing);
    await page.goto("/portal/crm/unit");
    const card = page.getByRole("listitem", { name: `Unit ${data.unitCode}` });
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const unitBox = page.getByRole("dialog", { name: `Unit ${data.unitCode}` });
    await unitBox.getByRole("button", { name: `Booking unit ${data.unitCode}` }).click();
    const dialog = page.getByRole("dialog", { name: `Booking unit ${data.unitCode}` });
    await dialog.getByRole("button", { name: "Buat booking" }).click();
    await expect(dialog.getByText("Pilih lead pembeli.")).toBeVisible();
    await dialog.getByRole("combobox", { name: "Pembeli" }).click();
    await page.getByRole("option", { name: data.leadName }).click();
    await dialog.getByRole("button", { name: "Buat booking" }).click();
    await expect(page.getByText(new RegExp(`Unit ${data.unitCode} dibooking`))).toBeVisible();
    await expect(unitBox.getByText("Booking", { exact: true }).first()).toBeVisible();

    const { data: deal } = await adminClient()
      .from("deals")
      .select("id, code, booking_fee, final_price, booking_fee_status")
      .eq("unit_id", data.unitId)
      .single();
    expect(deal).toMatchObject({
      booking_fee: 5_000_000,
      final_price: 650_000_000,
      booking_fee_status: "menunggu_bukti",
    });
    const { data: lead } = await adminClient()
      .from("leads")
      .select("stage")
      .eq("id", data.leadId)
      .single();
    expect(lead?.stage).toBe("booking_fee");
    const code = deal?.code ?? "";

    await page.goto("/portal/crm/booking");
    await expect(page.getByRole("heading", { level: 1, name: "Booking" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);
    const item = page.getByRole("listitem", { name: `Booking ${code}` });
    await expect(item.getByText("Menunggu bukti")).toBeVisible();
    await item.getByRole("button", { name: /^Lihat detail/ }).click();
    const box = page.getByRole("dialog", { name: `Booking ${code}` });
    await expectNoA11yViolations(page);
    await box.getByRole("button", { name: `Kirim bukti booking ${code}` }).click();
    const proof = page.getByRole("dialog", { name: `Kirim bukti booking ${code}` });
    await proof.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(proof.getByText("Unggah bukti transfer dulu.")).toBeVisible();
    await proof
      .getByLabel("File bukti booking fee")
      .setInputFiles({ name: "bukti.pdf", mimeType: "application/pdf", buffer: PDF });
    await proof.getByRole("button", { name: "Kirim bukti" }).click();
    await expect(page.getByText("Bukti booking terkirim ke keuangan.")).toBeVisible();
    await expect(box.getByText(/dicek keuangan/)).toBeVisible();
    await page.context().close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/booking");
    await finance
      .getByRole("listitem", { name: `Booking ${code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    await finance
      .getByRole("dialog", { name: `Booking ${code}` })
      .getByRole("button", { name: `Terima booking fee ${code}` })
      .click();
    await finance
      .getByRole("dialog", { name: `Terima booking fee ${code}?` })
      .getByRole("button", { name: "Ya, terima" })
      .click();
    await expect(finance.getByText(`Booking fee ${code} diterima.`)).toBeVisible();
    const { data: verified } = await adminClient()
      .from("deals")
      .select("booking_fee_status, booking_proof_path")
      .eq("id", deal?.id ?? "")
      .single();
    expect(verified?.booking_fee_status).toBe("terverifikasi");
    expect(verified?.booking_proof_path).toMatch(
      new RegExp(`^${deal?.id ?? ""}/booking-.+\\.pdf$`),
    );
    await financeContext.close();
  });

  test("manajer membatalkan booking yang belum dibayar, unit tersedia lagi", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "booking-batal" });
    const data = await seed(marketing);
    const { data: deal } = await adminClient()
      .from("deals")
      .insert({
        lead_id: data.leadId,
        unit_id: data.unitId,
        project_id: data.projectId,
        marketing_id: marketing.id,
        list_price: 650_000_000,
        final_price: 650_000_000,
        payment_method: "kpr",
        booking_fee: 5_000_000,
        booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id, code")
      .single();
    await adminClient().from("units").update({ status: "booking" }).eq("id", data.unitId);
    const code = deal?.code ?? "";

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/booking");
    await owner
      .getByRole("listitem", { name: `Booking ${code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    await owner
      .getByRole("dialog", { name: `Booking ${code}` })
      .getByRole("button", { name: `Batalkan booking ${code}` })
      .click();
    const dialog = owner.getByRole("dialog", { name: `Batalkan booking ${code}?` });
    await dialog.getByRole("button", { name: "Batalkan booking" }).click();
    await expect(dialog.getByText("Tulis alasan pembatalan, minimal 5 huruf.")).toBeVisible();
    await dialog.getByLabel("Alasan").fill("Konsumen menunda pembelian.");
    await dialog.getByRole("button", { name: "Batalkan booking" }).click();
    await expect(owner.getByText(`Booking ${code} dibatalkan. Unit tersedia lagi.`)).toBeVisible();
    const { data: unit } = await adminClient()
      .from("units")
      .select("status")
      .eq("id", data.unitId)
      .single();
    expect(unit?.status).toBe("tersedia");
    await ownerContext.close();
  });
});
