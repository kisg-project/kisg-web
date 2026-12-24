import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function kprDeal(marketing: TestUser) {
  const slug = `uji-kpr-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const code = `R${String(randomInt(100, 999))}-1`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block: "R",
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
      full_name: `Pembeli KPR ${randomUUID().slice(0, 6)}`,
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
    .select("id, code")
    .single();
  await adminClient()
    .from("payment_schedules")
    .insert({
      deal_id: deal?.id ?? "",
      seq: 1,
      kind: "pencairan_kpr",
      label: "Pencairan KPR bank",
      amount: 540_000_000,
      created_by: marketing.id,
    });
  return { dealId: deal?.id ?? "", code: deal?.code ?? "" };
}

async function bank(name: string) {
  const { data } = await adminClient().from("kpr_banks").insert({ name }).select("id").single();
  return data?.id ?? "";
}

test.describe("Proses KPR", () => {
  test("owner menambah bank mitra dengan validasi", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/kpr");
    await expect(page.getByRole("heading", { level: 1, name: "KPR" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);
    await page.getByRole("button", { name: "Tambah bank" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Tambah bank mitra" });
    await dialog.getByRole("button", { name: "Simpan bank" }).click();
    await expect(dialog.getByText("Isi nama bank, minimal 2 huruf.")).toBeVisible();
    const name = `Bank Uji ${randomUUID().slice(0, 6)}`;
    await dialog.getByLabel("Nama bank").fill(name);
    await dialog.getByLabel("Nomor HP kontak (opsional)").fill("0812");
    await dialog.getByRole("button", { name: "Simpan bank" }).click();
    await expect(dialog.getByText("Nomor HP tidak valid.")).toBeVisible();
    await dialog.getByLabel("Nomor HP kontak (opsional)").fill("081234567890");
    await dialog.getByRole("button", { name: "Simpan bank" }).click();
    await expect(page.getByText("Bank ditambahkan.")).toBeVisible();
    await expect(page.getByRole("listitem", { name: `Bank ${name}` })).toBeVisible();
    const { data } = await adminClient()
      .from("kpr_banks")
      .select("contact_phone, is_active")
      .eq("name", name)
      .single();
    expect(data).toEqual({ contact_phone: "+6281234567890", is_active: true });
    await context.close();
  });

  test("marketing mengajukan, owner memproses sampai akad, keuangan mencatat pencairan", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const marketing = await createPortalUser({ role: "marketing", prefix: "kpr" });
    const data = await kprDeal(marketing);
    const bankName = `Bank Proses ${randomUUID().slice(0, 6)}`;
    await bank(bankName);

    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Proses KPR" });
    await expect(section.getByText("Belum ada pengajuan KPR")).toBeVisible();
    await section.getByRole("button", { name: "Ajukan ke bank" }).click();
    const create = page.getByRole("dialog", { name: `Ajukan KPR ${data.code}` });
    await create.getByRole("button", { name: "Ajukan KPR" }).click();
    await expect(create.getByText("Pilih bank.")).toBeVisible();
    await create.getByRole("combobox", { name: "Bank" }).click();
    await page.getByRole("option", { name: bankName }).click();
    await create.getByLabel("Plafon pengajuan (Rp)").fill("540000000");
    await create.getByLabel("Tenor (bulan)").fill("180");
    await create.getByRole("button", { name: "Ajukan KPR" }).click();
    await expect(page.getByText("Pengajuan KPR dibuat.")).toBeVisible();
    const card = section.getByRole("listitem", { name: `KPR ${bankName}` });
    await expect(card.getByText("Pengumpulan berkas")).toBeVisible();
    await expectNoA11yViolations(page);
    await page.context().close();

    const { data: application } = await adminClient()
      .from("kpr_applications")
      .select("id, stage, requested_amount")
      .eq("deal_id", data.dealId)
      .single();
    expect(application).toMatchObject({ stage: "berkas", requested_amount: 540_000_000 });

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto(`/portal/crm/booking/${data.dealId}`);
    const ownerCard = owner
      .getByRole("region", { name: "Proses KPR" })
      .getByRole("listitem", { name: `KPR ${bankName}` });
    await ownerCard.getByRole("button", { name: /^Lihat detail/ }).click();
    const box = owner.getByRole("dialog", { name: `KPR ${bankName}` });
    const advance = async (stage: string, fill?: () => Promise<void>) => {
      await box.getByRole("button", { name: `Ubah tahap KPR ${bankName}` }).click();
      const dialog = owner.getByRole("dialog", { name: `Ubah tahap KPR ${bankName}` });
      await dialog.getByRole("combobox", { name: "Tahap baru" }).click();
      await owner.getByRole("option", { name: stage }).click();
      if (fill) await fill();
      await dialog.getByRole("button", { name: "Simpan tahap" }).click();
      await expect(owner.getByText(`Tahap KPR: ${stage}.`)).toBeVisible();
    };
    await advance("BI checking atau SLIK");
    await advance("Appraisal");
    await box.getByRole("button", { name: `Ubah tahap KPR ${bankName}` }).click();
    const sp3k = owner.getByRole("dialog", { name: `Ubah tahap KPR ${bankName}` });
    await expect(sp3k.getByText("Sekarang: Appraisal.")).toBeVisible();
    await expect(sp3k.getByRole("combobox", { name: "Tahap baru" })).toHaveText("SP3K terbit");
    await sp3k.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(sp3k.getByText("Isi nomor SP3K.")).toBeVisible();
    await sp3k.getByRole("button", { name: "Batal" }).click();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    await advance("SP3K terbit", async () => {
      const dialog = owner.getByRole("dialog", { name: `Ubah tahap KPR ${bankName}` });
      await dialog.getByLabel("Plafon disetujui (Rp)").fill("500000000");
      await dialog.getByLabel("Nomor SP3K").fill("SP3K/UJI/001");
      await dialog.getByLabel("Tanggal SP3K").fill(today);
    });
    await advance("Akad kredit", async () => {
      await owner
        .getByRole("dialog", { name: `Ubah tahap KPR ${bankName}` })
        .getByLabel("Tanggal akad kredit")
        .fill(today);
    });
    await expect(
      box.getByRole("list", { name: `Riwayat KPR ${bankName}` }).getByRole("listitem"),
    ).toHaveCount(5);
    await ownerContext.close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/kpr");
    await finance
      .getByRole("listitem", { name: `KPR ${bankName}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const financeBox = finance.getByRole("dialog", { name: `KPR ${bankName}` });
    await financeBox.getByRole("button", { name: `Catat pencairan ${bankName}` }).click();
    const pay = finance.getByRole("dialog", { name: `Catat pencairan ${bankName}` });
    await pay.getByLabel("Keterangan").fill("Termin progres 60%");
    await pay.getByLabel("Nominal (Rp)").fill("600000000");
    await pay.getByRole("button", { name: "Simpan pencairan" }).click();
    await expect(pay.getByRole("alert")).toHaveText("Nominal melebihi sisa plafon yang disetujui.");
    await pay.getByLabel("Nominal (Rp)").fill("300000000");
    await pay.getByRole("button", { name: "Simpan pencairan" }).click();
    await expect(finance.getByText("Pencairan KPR tercatat.")).toBeVisible();
    await expect(financeBox.getByText("Pencairan", { exact: true }).first()).toBeVisible();
    await expectNoA11yViolations(finance);
    await financeContext.close();

    const [{ data: schedule }, { data: payments }, { data: final }] = await Promise.all([
      adminClient()
        .from("payment_schedules")
        .select("paid_amount, status")
        .eq("deal_id", data.dealId)
        .single(),
      adminClient()
        .from("customer_payments")
        .select("amount, status, proof_path")
        .eq("deal_id", data.dealId),
      adminClient()
        .from("kpr_applications")
        .select("stage")
        .eq("id", application?.id ?? "")
        .single(),
    ]);
    expect(schedule).toEqual({ paid_amount: 300_000_000, status: "sebagian" });
    expect(payments).toEqual([{ amount: 300_000_000, status: "diterima", proof_path: null }]);
    expect(final?.stage).toBe("pencairan");
    const { data: notes } = await adminClient()
      .from("notifications")
      .select("kind")
      .eq("user_id", marketing.id)
      .eq("kind", "kpr_tahap");
    expect(notes?.length).toBeGreaterThanOrEqual(5);
  });

  test("booking cash tidak menampilkan proses KPR, marketing tidak bisa mengubah tahap", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "kpr-akses" });
    const data = await kprDeal(marketing);
    const bankId = await bank(`Bank Akses ${randomUUID().slice(0, 6)}`);
    await adminClient().from("kpr_applications").insert({
      deal_id: data.dealId,
      bank_id: bankId,
      requested_amount: 500_000_000,
      tenor_months: 120,
    });
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const card = page.getByRole("region", { name: "Proses KPR" }).getByRole("listitem");
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: /Ubah tahap/ })).toHaveCount(
      0,
    );
    await page.context().close();

    await adminClient()
      .from("deals")
      .update({ payment_method: "cash_keras" })
      .eq("id", data.dealId);
    const again = await login(browser, marketing);
    await again.goto(`/portal/crm/booking/${data.dealId}`);
    await expect(again.getByRole("region", { name: "Proses KPR" })).toHaveCount(0);
    await again.context().close();
  });
});
