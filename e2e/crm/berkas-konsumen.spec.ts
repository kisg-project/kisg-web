import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PHOTO = "e2e/fixtures/files/exif-gps-rotated.jpg";

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function kprDeal(marketing: TestUser) {
  const slug = `uji-berkas-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `B${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: "B",
      number: code,
      code,
      price: 600_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const leadName = `Pembeli Berkas ${randomUUID().slice(0, 6)}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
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
      status: "booking",
    })
    .select("id")
    .single();
  return { leadId: lead?.id ?? "", leadName, dealId: deal?.id ?? "" };
}

test.describe("Berkas konsumen", () => {
  test("marketing mengunggah berkas, keuangan menolak, owner memvalidasi", async ({ browser }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "berkas" });
    const data = await kprDeal(marketing);
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/${data.leadId}`);
    const region = page.getByRole("region", { name: "Berkas konsumen" });
    await expect(region.getByText("0 dari 6 berkas wajib valid")).toBeVisible();
    await expect(region.getByText("Belum ada berkas")).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await region.getByRole("button", { name: "Unggah berkas" }).click();
    const dialog = page.getByRole("dialog", { name: "Unggah berkas konsumen" });
    await dialog.getByRole("button", { name: "Simpan berkas" }).click();
    await expect(dialog.getByText("Pilih foto atau PDF berkas.")).toBeVisible();
    await dialog.getByLabel("File berkas konsumen").setInputFiles(PHOTO);
    await dialog.getByRole("button", { name: "Simpan berkas" }).click();
    await expect(page.getByText("Berkas tersimpan.")).toBeVisible();
    await expect(region.getByRole("listitem", { name: "Berkas KTP" })).toBeVisible();

    await region.getByRole("button", { name: "Unggah berkas" }).click();
    await dialog.getByRole("combobox", { name: "Jenis berkas" }).click();
    await page.getByRole("option", { name: "NPWP" }).click();
    await dialog
      .getByLabel("File berkas konsumen")
      .setInputFiles({ name: "npwp.pdf", mimeType: "application/pdf", buffer: PDF });
    await dialog.getByRole("button", { name: "Simpan berkas" }).click();
    await expect(region.getByRole("listitem", { name: "Berkas NPWP" })).toBeVisible();

    const { data: rows } = await adminClient()
      .from("customer_documents")
      .select("id, kind, path, mime_type, size_bytes, status")
      .eq("lead_id", data.leadId)
      .order("created_at");
    expect(rows?.map((row) => [row.kind, row.status])).toEqual([
      ["ktp", "menunggu_cek"],
      ["npwp", "menunggu_cek"],
    ]);
    const ktp = rows?.[0];
    expect(ktp?.path).toMatch(new RegExp(`^${data.leadId}/`));
    expect(["image/webp", "image/jpeg"]).toContain(ktp?.mime_type);
    const { data: stored } = await adminClient()
      .storage.from("customer-documents")
      .download(ktp?.path ?? "");
    expect(stored?.size ?? Infinity).toBeLessThanOrEqual(800 * 1024);
    await page.context().close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto(`/portal/crm/booking/${data.dealId}`);
    const financeRegion = finance.getByRole("region", { name: "Berkas konsumen" });
    await financeRegion.getByRole("button", { name: "Tolak KTP" }).click();
    const reject = finance.getByRole("dialog", { name: "Tolak KTP?" });
    await reject.getByRole("button", { name: "Tolak berkas" }).click();
    await expect(reject.getByText("Tulis alasan penolakan, minimal 5 huruf.")).toBeVisible();
    await reject.getByLabel("Alasan").fill("Foto buram, nomor NIK tidak terbaca.");
    await reject.getByRole("button", { name: "Tolak berkas" }).click();
    await expect(finance.getByText("KTP ditolak.")).toBeVisible();
    await expect(
      financeRegion.getByRole("listitem", { name: "Berkas KTP" }).getByText("Ditolak", {
        exact: true,
      }),
    ).toBeVisible();
    await expectNoA11yViolations(finance);
    await financeContext.close();

    const { data: notes } = await adminClient()
      .from("notifications")
      .select("title, href")
      .eq("user_id", marketing.id)
      .eq("kind", "berkas_konsumen_ditolak");
    expect(notes).toEqual([
      { title: "Berkas konsumen ditolak", href: `/portal/crm/${data.leadId}` },
    ]);

    const managerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const manager = await managerContext.newPage();
    await manager.goto(`/portal/crm/booking/${data.dealId}`);
    const managerRegion = manager.getByRole("region", { name: "Berkas konsumen" });
    await managerRegion.getByRole("button", { name: "Tandai NPWP valid" }).click();
    await manager
      .getByRole("dialog", { name: "Tandai NPWP valid?" })
      .getByRole("button", { name: "Ya, valid" })
      .click();
    await expect(manager.getByText("NPWP valid.")).toBeVisible();
    await expect(managerRegion.getByText("1 dari 6 berkas wajib valid")).toBeVisible();
    await managerContext.close();

    const { data: npwp } = await adminClient()
      .from("customer_documents")
      .select("status, reviewed_by")
      .eq("lead_id", data.leadId)
      .eq("kind", "npwp")
      .single();
    expect(npwp?.status).toBe("valid");
    expect(npwp?.reviewed_by).not.toBeNull();
  });

  test("marketing lain tidak bisa membuka berkas dan file selain foto atau PDF ditolak", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "berkas-asli" });
    const other = await createPortalUser({ role: "marketing", prefix: "berkas-lain" });
    const data = await kprDeal(marketing);
    const path = `${data.leadId}/${randomUUID()}.pdf`;
    await adminClient()
      .storage.from("customer-documents")
      .upload(path, PDF, { contentType: "application/pdf" });
    const { data: doc } = await adminClient()
      .from("customer_documents")
      .insert({
        lead_id: data.leadId,
        kind: "kk",
        path,
        mime_type: "application/pdf",
        size_bytes: PDF.length,
        created_by: marketing.id,
      })
      .select("id")
      .single();

    const page = await login(browser, other);
    const view = await page.request.get(`/portal/crm/berkas?dokumen=${doc?.id ?? ""}`, {
      maxRedirects: 0,
    });
    expect(view.status()).toBe(404);
    const upload = await page.request.post("/portal/crm/berkas", {
      multipart: {
        lead: data.leadId,
        file: { name: "catatan.txt", mimeType: "text/plain", buffer: Buffer.from("halo") },
      },
    });
    expect(upload.status()).toBe(400);
    expect(await upload.json()).toMatchObject({ message: "Berkas harus foto atau PDF." });
    const blocked = await page.request.post("/portal/crm/berkas", {
      multipart: {
        lead: data.leadId,
        file: { name: "kk.pdf", mimeType: "application/pdf", buffer: PDF },
      },
    });
    expect(blocked.status()).toBe(404);
    await page.context().close();

    const owner = await login(browser, marketing);
    const own = await owner.request.get(`/portal/crm/berkas?dokumen=${doc?.id ?? ""}`, {
      maxRedirects: 0,
    });
    expect(own.status()).toBe(307);
    expect(own.headers().location).toContain("/storage/v1/object/sign/customer-documents/");
    await owner.context().close();
  });
});
