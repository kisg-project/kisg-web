import { randomInt, randomUUID } from "node:crypto";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function ppjbDeal(marketing: TestUser, paid: boolean) {
  const slug = `uji-akad-${randomUUID().slice(0, 6)}`;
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
      block: "K",
      number: code,
      code,
      price: 500_000_000,
      status: "booking",
    })
    .select("id")
    .single();
  const leadName = `Pembeli Akad ${randomUUID().slice(0, 6)}`;
  const phone = `+62813${String(randomInt(10_000_000, 99_999_999))}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
      phone,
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
      payment_method: "cash_keras",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      status: "ppjb",
      spr_status: "ditandatangani",
      ppjb_status: "ditandatangani",
      ppjb_number: `PPJB/KIS/2026/12/${String(randomInt(1000, 9999))}`,
    })
    .select("id, code")
    .single();
  const dealId = deal?.id ?? "";
  await adminClient().from("deal_buyers").insert({
    deal_id: dealId,
    full_name: leadName,
    nik: "3216010101010011",
    address: "Jl. Uji Akad No. 11, Bekasi",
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
        paid_amount: 5_000_000,
        status: "lunas",
        created_by: marketing.id,
      },
      {
        deal_id: dealId,
        seq: 2,
        kind: "pelunasan",
        label: "Pelunasan",
        amount: 495_000_000,
        paid_amount: paid ? 495_000_000 : 0,
        status: paid ? "lunas" : "belum_bayar",
        created_by: marketing.id,
      },
    ]);
  return { dealId, code: deal?.code ?? "", unitId: unit?.id ?? "", leadId: lead?.id ?? "" };
}

test.describe("Akad dan serah terima", () => {
  test("owner mencatat akad, serah terima kunci, mengunduh dan mengunggah BAST", async ({
    browser,
  }) => {
    await adminClient()
      .from("sales_settings")
      .update({ ppjb_signer_name: "Direktur Uji Akad", ppjb_signer_title: "Direktur Utama" })
      .eq("id", true);
    const marketing = await createPortalUser({ role: "marketing", prefix: "akad" });
    const data = await ppjbDeal(marketing, true);
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Akad dan serah terima" });
    await expect(section.getByText(/Catat akad setelah tagihan lunas/)).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await section.getByRole("button", { name: "Catat akad" }).click();
    const akad = page.getByRole("dialog", { name: `Catat akad ${data.code}` });
    await akad.getByRole("button", { name: "Simpan akad" }).click();
    await expect(akad.getByText("Isi nomor akta AJB.")).toBeVisible();
    await expect(akad.getByText("Isi nama notaris atau PPAT.")).toBeVisible();
    await akad.getByLabel("Nomor akta AJB").fill("AJB-123/2026");
    await akad.getByLabel("Notaris atau PPAT").fill("Notaris Uji, S.H., M.Kn.");
    await akad.getByLabel("Pilih scan akta (opsional)").setInputFiles({
      name: "akta.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await akad.getByRole("button", { name: "Simpan akad" }).click();
    await expect(page.getByText(`Akad ${data.code} tercatat. Unit terjual.`)).toBeVisible();
    await expect(section.getByText("AJB-123/2026")).toBeVisible();
    await expect(section.getByRole("link", { name: "Lihat scan AJB" })).toBeVisible();

    const [{ data: deal }, { data: unit }, { data: lead }] = await Promise.all([
      adminClient().from("deals").select("status, ajb_path").eq("id", data.dealId).single(),
      adminClient().from("units").select("status").eq("id", data.unitId).single(),
      adminClient().from("leads").select("stage").eq("id", data.leadId).single(),
    ]);
    expect(deal?.status).toBe("akad");
    expect(deal?.ajb_path).toMatch(new RegExp(`^${data.dealId}/ajb-.+\\.pdf$`));
    expect(unit?.status).toBe("terjual");
    expect(lead?.stage).toBe("akad");

    await section.getByRole("button", { name: "Serah terima kunci" }).click();
    const handover = page.getByRole("dialog", { name: `Serah terima kunci ${data.code}` });
    await handover.getByLabel("Jumlah kunci").fill("0");
    await handover.getByRole("button", { name: "Simpan serah terima" }).click();
    await expect(handover.getByText("Isi jumlah kunci, 1 sampai 50.")).toBeVisible();
    await handover.getByLabel("Jumlah kunci").fill("3");
    await handover.getByLabel("Angka meter listrik (opsional)").fill("1234 kWh");
    await handover.getByRole("button", { name: "Simpan serah terima" }).click();
    await expect(page.getByText(/Serah terima tercatat, BAST\/KIS\//)).toBeVisible();
    const { data: closed } = await adminClient()
      .from("deals")
      .select("status, bast_number, bast_keys")
      .eq("id", data.dealId)
      .single();
    expect(closed?.status).toBe("serah_terima");
    expect(closed?.bast_keys).toBe(3);
    const bastNumber = closed?.bast_number ?? "";
    expect(bastNumber).toMatch(/^BAST\/KIS\/\d{4}\/\d{2}\/\d{4}$/);

    const download = page.waitForEvent("download");
    await section.getByRole("button", { name: `Unduh PDF ${bastNumber}` }).click();
    expect((await download).suggestedFilename()).toMatch(/^bast-kis-.+\.pdf$/);

    await section.getByRole("button", { name: `Unggah ${bastNumber} bertanda tangan` }).click();
    const signed = page.getByRole("dialog", { name: `Unggah ${bastNumber} bertanda tangan` });
    await signed.getByRole("button", { name: "Simpan BAST" }).click();
    await expect(signed.getByText("Unggah PDF BAST bertanda tangan dulu.")).toBeVisible();
    await signed.getByLabel("Pilih PDF BAST").setInputFiles({
      name: "bast.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await signed.getByRole("button", { name: "Simpan BAST" }).click();
    await expect(page.getByText(`${bastNumber} bertanda tangan tersimpan.`)).toBeVisible();
    await expect(section.getByRole("link", { name: "Lihat BAST bertanda tangan" })).toBeVisible();
    await context.close();
  });

  test("akad ditolak selama tagihan belum lunas", async ({ browser }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "akad-belum" });
    const data = await ppjbDeal(marketing, false);
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Akad dan serah terima" });
    await section.getByRole("button", { name: "Catat akad" }).click();
    const akad = page.getByRole("dialog", { name: `Catat akad ${data.code}` });
    await akad.getByLabel("Nomor akta AJB").fill("AJB-124/2026");
    await akad.getByLabel("Notaris atau PPAT").fill("Notaris Uji");
    await akad.getByRole("button", { name: "Simpan akad" }).click();
    await expect(akad.getByRole("alert")).toHaveText(
      "Masih ada tagihan konsumen yang belum lunas.",
    );
    const { data: deal } = await adminClient()
      .from("deals")
      .select("status")
      .eq("id", data.dealId)
      .single();
    expect(deal?.status).toBe("ppjb");
    await context.close();
  });
});
