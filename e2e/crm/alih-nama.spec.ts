import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const FEE = 2_500_000;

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

function nik(): string {
  return `3201${String(randomInt(100_000_000_000, 999_999_999_999))}`;
}

async function seed(marketing: TestUser) {
  const slug = `uji-alih-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const block = `N${String(randomInt(100, 999))}`;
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
  const oldName = `Pembeli Lama ${randomUUID().slice(0, 6)}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: oldName,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
      stage: "booking_fee",
      first_response_at: new Date().toISOString(),
    })
    .select("id, phone")
    .single();
  const sprNumber = `SPR/UJI/${randomUUID().slice(0, 8)}`;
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
      status: "spr",
      spr_status: "ditandatangani",
      spr_number: sprNumber,
    })
    .select("id, code")
    .single();
  const dealId = deal?.id ?? "";
  await adminClient()
    .from("deals")
    .update({ spr_signed_path: `${dealId}/spr-uji.pdf` })
    .eq("id", dealId);
  await adminClient()
    .from("deal_buyers")
    .insert({
      deal_id: dealId,
      full_name: oldName,
      nik: nik(),
      address: "Jalan Lama Nomor 1, Bekasi",
      phone: lead?.phone ?? "",
    });
  return { dealId, code: deal?.code ?? "", oldName, sprNumber };
}

test.describe("Alih nama pembeli", () => {
  test("owner mengatur biaya alih nama", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/booking");
    await page.getByRole("button", { name: "Biaya alih nama" }).click();
    const dialog = page.getByRole("dialog", { name: "Biaya alih nama" });
    await dialog.getByLabel("Biaya alih nama (Rp)").fill("");
    await dialog.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(dialog.getByText("Isi biaya alih nama, boleh 0.")).toBeVisible();
    await dialog.getByLabel("Biaya alih nama (Rp)").fill(String(FEE));
    await dialog.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(page.getByText("Biaya alih nama tersimpan.")).toBeVisible();
    const { data } = await adminClient()
      .from("sales_settings")
      .select("name_transfer_fee")
      .eq("id", true)
      .single();
    expect(data?.name_transfer_fee).toBe(FEE);
    await context.close();
  });

  test("marketing mengajukan alih nama dengan bukti biaya, owner menyetujui, SPR dibuat ulang", async ({
    browser,
  }) => {
    await adminClient().from("sales_settings").update({ name_transfer_fee: FEE }).eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "alih" });
    const data = await seed(marketing);
    const newName = `Pembeli Baru ${randomUUID().slice(0, 6)}`;

    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Alih nama pembeli" });
    await expect(
      section.getByRole("button", { name: `Ajukan alih nama ${data.code}` }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    await section.getByRole("button", { name: `Ajukan alih nama ${data.code}` }).click();
    const dialog = page.getByRole("dialog", { name: `Ajukan alih nama ${data.code}` });
    await dialog.getByRole("button", { name: "Ajukan alih nama" }).click();
    await expect(dialog.getByText("NIK harus 16 angka.")).toBeVisible();
    await expect(dialog.getByText("Tulis alasan alih nama, minimal 10 huruf.")).toBeVisible();
    await dialog.getByLabel("Nama pembeli baru sesuai KTP").fill(newName);
    await dialog.getByLabel("NIK pembeli baru").fill(nik());
    await dialog.getByLabel("Alamat sesuai KTP").fill("Jalan Baru Nomor 2, Bekasi");
    await dialog.getByLabel("Nomor HP pembeli baru").fill("0812 3456 7890");
    await dialog.getByLabel("Alasan alih nama").fill("Pembeli lama pindah tugas ke luar pulau.");
    await dialog.getByRole("button", { name: "Ajukan alih nama" }).click();
    await expect(dialog.getByText("Unggah bukti transfer biaya alih nama dulu.")).toBeVisible();
    await dialog.getByLabel("File bukti biaya alih nama").setInputFiles({
      name: "bukti-alih-nama.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"),
    });
    await dialog.getByRole("button", { name: "Ajukan alih nama" }).click();
    await expect(page.getByText("Alih nama diajukan untuk persetujuan.")).toBeVisible();
    const item = section.getByRole("listitem", { name: `Alih nama ke ${newName}` });
    await expect(item.getByText("Menunggu persetujuan")).toBeVisible();
    await expect(item.getByRole("link", { name: "Lihat bukti biaya" })).toBeVisible();

    const owner = await createPortalUser({ role: "owner", prefix: "owner-alih" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Alih nama ${data.code}` });
    await expect(card.getByText(`${data.oldName} ke ${newName}`).first()).toBeVisible();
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

    const [{ data: deal }, { data: buyer }, { data: request }] = await Promise.all([
      adminClient()
        .from("deals")
        .select("status, spr_status, spr_number, spr_signed_path")
        .eq("id", data.dealId)
        .single(),
      adminClient()
        .from("deal_buyers")
        .select("full_name, phone")
        .eq("deal_id", data.dealId)
        .single(),
      adminClient()
        .from("buyer_transfer_requests")
        .select("status, fee_amount, fee_proof_path, old_documents")
        .eq("deal_id", data.dealId)
        .single(),
    ]);
    expect(deal).toEqual({
      status: "booking",
      spr_status: "draf",
      spr_number: null,
      spr_signed_path: null,
    });
    expect(buyer).toEqual({ full_name: newName, phone: "+6281234567890" });
    expect(request?.status).toBe("disetujui");
    expect(request?.fee_amount).toBe(FEE);
    expect(request?.fee_proof_path).toMatch(new RegExp(`^${data.dealId}/alih_nama-`));
    expect(request?.old_documents).toMatchObject({ spr_number: data.sprNumber });

    await page.reload();
    await expect(page.getByText(newName).first()).toBeVisible();
    await expect(
      section
        .getByRole("listitem", { name: `Alih nama ke ${newName}` })
        .getByRole("link", { name: `SPR lama ${data.sprNumber}` }),
    ).toBeVisible();

    await page.goto("/portal/crm/booking");
    await page
      .getByRole("listitem", { name: `Booking ${data.code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const detail = page.getByRole("dialog", { name: `Booking ${data.code}` });
    await detail.getByRole("button", { name: `Buat SPR ${data.code}` }).click();
    const spr = page.getByRole("dialog", { name: `Buat SPR ${data.code}` });
    await expect(spr.getByLabel("Nama sesuai KTP")).toHaveValue(newName);
    await expect(spr.getByLabel("Alamat sesuai KTP")).toHaveValue("Jalan Baru Nomor 2, Bekasi");
    await page.context().close();
  });
});
