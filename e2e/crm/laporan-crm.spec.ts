import { randomInt, randomUUID } from "node:crypto";
import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

const PRICE = 500_000_000;

function phone(): string {
  return `+62813${String(randomInt(10_000_000, 99_999_999))}`;
}

function currentMonth(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
    .format(new Date())
    .slice(0, 7);
}

async function seedProject(prefix: string) {
  const slug = `${prefix}-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id, name")
    .single();
  return { id: project?.id ?? "", name: project?.name ?? "" };
}

async function seedReport() {
  const marketing = await createPortalUser({ role: "marketing", prefix: "laporan-crm" });
  const project = await seedProject("uji-laporan");
  const block = `R${String(randomInt(100, 999))}`;
  const { data: units } = await adminClient()
    .from("units")
    .insert([
      {
        project_id: project.id,
        block,
        number: "1",
        code: `${block}-1`,
        price: PRICE,
        status: "booking",
      },
      {
        project_id: project.id,
        block,
        number: "2",
        code: `${block}-2`,
        price: PRICE,
        status: "tersedia",
      },
    ])
    .select("id, code")
    .order("code");
  const now = Date.now();
  const lead = (
    name: string,
    source: "meta_lead_ads" | "walk_in",
    stage: string,
    minutes: number,
  ) => ({
    full_name: `${name} ${randomUUID().slice(0, 4)}`,
    phone: phone(),
    source_kind: source,
    owner_id: marketing.id,
    project_id: project.id,
    stage: stage as "negosiasi",
    first_response_at: new Date(now + minutes * 60_000).toISOString(),
  });
  const { data: leads } = await adminClient()
    .from("leads")
    .insert([
      lead("Calon Iklan", "meta_lead_ads", "negosiasi", 10),
      { ...lead("Calon Batal", "meta_lead_ads", "batal", 50), lost_reason_code: "harga" as const },
      lead("Pembeli Laporan", "walk_in", "booking_fee", 20),
    ])
    .select("id, full_name, source_kind");
  const buyer = leads?.find((item) => item.source_kind === "walk_in");
  const { data: deal } = await adminClient()
    .from("deals")
    .insert({
      lead_id: buyer?.id ?? "",
      unit_id: units?.[0]?.id ?? "",
      project_id: project.id,
      marketing_id: marketing.id,
      list_price: PRICE,
      final_price: PRICE,
      payment_method: "kpr",
      booking_fee: 5_000_000,
      booking_due_at: new Date(now + 86_400_000).toISOString(),
    })
    .select("id, code")
    .single();
  await adminClient()
    .from("deals")
    .update({ status: "spr" })
    .eq("id", deal?.id ?? "");
  await adminClient()
    .from("payment_schedules")
    .insert({
      deal_id: deal?.id ?? "",
      seq: 1,
      kind: "uang_muka",
      label: "Uang muka",
      amount: 50_000_000,
      paid_amount: 50_000_000,
    });
  await adminClient()
    .from("marketing_spends")
    .insert({
      month: `${currentMonth()}-01`,
      project_id: project.id,
      source: "meta_lead_ads",
      amount: 3_000_000,
    });
  return {
    project,
    marketing,
    buyerName: buyer?.full_name ?? "",
    dealCode: deal?.code ?? "",
    unitCode: units?.[0]?.code ?? "",
  };
}

test.describe("Laporan CRM", () => {
  test("owner membuka laporan dari CRM dan melihat funnel, sumber, respons, dan penjualan", async ({
    browser,
  }) => {
    const data = await seedReport();
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm");
    await page
      .getByRole("navigation", { name: "Menu CRM" })
      .getByRole("link", { name: "Laporan" })
      .click();
    await expect(page).toHaveURL("/portal/crm/laporan");
    await expect(page.getByRole("heading", { level: 1, name: "Laporan CRM" })).toBeVisible();

    const filter = page.getByRole("form", { name: "Filter laporan" });
    await filter.getByRole("combobox", { name: "Proyek" }).click();
    await page.getByRole("option", { name: data.project.name }).click();
    await expect(page).toHaveURL(`/portal/crm/laporan?proyek=${data.project.id}`);

    const funnel = page.getByRole("list", { name: "Funnel tahap lead" });
    await expect(funnel.getByRole("listitem", { name: "Baru: 3" })).toBeVisible();
    await expect(funnel.getByRole("listitem", { name: "Negosiasi: 2" })).toBeVisible();
    await expect(funnel.getByRole("listitem", { name: "Booking fee: 1" })).toBeVisible();
    await expect(page.getByText("Rp 1.000.000", { exact: true })).toBeVisible();

    const meta = page.getByRole("listitem", { name: "Sumber Iklan Meta" });
    await expect(meta.getByText("2 lead, 0 closing")).toBeVisible();
    await meta.getByRole("button", { name: /^Lihat detail/ }).click();
    const metaDialog = page.getByRole("dialog", { name: "Sumber Iklan Meta" });
    await expect(metaDialog.getByText("Rp 3.000.000")).toBeVisible();
    await expect(metaDialog.getByText("Rp 1.500.000")).toBeVisible();
    await metaDialog.getByRole("button", { name: "Tutup" }).click();

    await expect(
      page
        .getByRole("listitem", { name: `Marketing ${data.marketing.fullName}` })
        .getByText("1 closing"),
    ).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Alasan lead batal" })
        .getByRole("listitem", { name: "Harga tidak cocok: 1" }),
    ).toBeVisible();

    const sale = page.getByRole("listitem", { name: `Penjualan ${data.dealCode}` });
    await expect(sale.getByText(`${data.dealCode}, ${data.buyerName}`)).toBeVisible();
    await sale.getByRole("button", { name: /^Lihat detail/ }).click();
    const saleDialog = page.getByRole("dialog", { name: `Penjualan ${data.dealCode}` });
    await expect(saleDialog.getByText("Rp 50.000.000")).toBeVisible();
    await expect(saleDialog.getByText("Rp 450.000.000")).toBeVisible();
    await saleDialog.getByRole("button", { name: "Tutup" }).click();

    await expectNoA11yViolations(page);
    await expectResponsive(page);
    await context.close();
  });

  test("proyek tanpa data menampilkan keadaan kosong", async ({ browser }) => {
    const project = await seedProject("laporan-kosong");
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto(`/portal/crm/laporan?periode=bulan-lalu&proyek=${project.id}`);
    await expect(page.getByText("Belum ada lead di periode ini")).toBeVisible();
    await expect(page.getByText("Belum ada penjualan di periode ini")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Periode" })).toHaveText("Bulan lalu");
    await expectNoA11yViolations(page);
    await context.close();
  });

  test("manajer marketing mencatat, mengubah, dan menghapus biaya pemasaran", async ({
    browser,
  }) => {
    const project = await seedProject("biaya-iklan");
    const context = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const page = await context.newPage();
    await page.goto("/portal/crm/laporan");
    await page.getByRole("link", { name: "Biaya pemasaran" }).click();
    await expect(page).toHaveURL("/portal/crm/biaya-pemasaran");

    await page.getByRole("button", { name: "Catat biaya" }).click();
    const dialog = page.getByRole("dialog", { name: "Catat biaya pemasaran" });
    await dialog.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(dialog.getByText("Isi jumlah biaya.")).toBeVisible();
    await dialog.getByRole("combobox", { name: "Proyek" }).click();
    await page.getByRole("option", { name: project.name }).click();
    await dialog.getByRole("combobox", { name: "Sumber lead" }).click();
    await page.getByRole("option", { name: "Instagram" }).click();
    await dialog.getByLabel("Jumlah biaya").fill("2500000");
    await dialog.getByLabel("Catatan (opsional)").fill("Iklan story");
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(page.getByText("Biaya pemasaran dicatat.")).toBeVisible();

    const { data: saved } = await adminClient()
      .from("marketing_spends")
      .select("id, month, source, amount, note, deleted_at")
      .eq("project_id", project.id)
      .single();
    expect(saved).toMatchObject({
      month: `${currentMonth()}-01`,
      source: "instagram",
      amount: 2_500_000,
      note: "Iklan story",
      deleted_at: null,
    });

    await page.getByRole("button", { name: "Catat biaya" }).click();
    const again = page.getByRole("dialog", { name: "Catat biaya pemasaran" });
    await again.getByRole("combobox", { name: "Proyek" }).click();
    await page.getByRole("option", { name: project.name }).click();
    await again.getByRole("combobox", { name: "Sumber lead" }).click();
    await page.getByRole("option", { name: "Instagram" }).click();
    await again.getByLabel("Jumlah biaya").fill("1000000");
    await again.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(
      again.getByText("Biaya untuk bulan, proyek, dan sumber ini sudah ada. Ubah biaya itu saja."),
    ).toBeVisible();
    await again.getByRole("button", { name: "Batal" }).click();

    const row = page.getByRole("listitem", {
      name: new RegExp(`^Biaya Instagram, ${project.name}`),
    });
    await row.getByRole("button", { name: /^Ubah biaya Instagram/ }).click();
    const edit = page.getByRole("dialog", { name: /^Ubah biaya Instagram/ });
    await edit.getByLabel("Jumlah biaya").fill("4000000");
    await edit.getByRole("button", { name: "Simpan biaya" }).click();
    await expect(page.getByText("Biaya pemasaran diperbarui.")).toBeVisible();
    await expect(row.getByText(/Rp 4\.000\.000/)).toBeVisible();

    await row.getByRole("button", { name: /^Hapus biaya Instagram/ }).click();
    await page
      .getByRole("dialog", { name: /^Hapus biaya Instagram/ })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText("Biaya pemasaran dihapus.")).toBeVisible();
    await expect(row).toHaveCount(0);
    const { data: deleted } = await adminClient()
      .from("marketing_spends")
      .select("amount, deleted_at")
      .eq("id", saved?.id ?? "")
      .single();
    expect(deleted?.amount).toBe(4_000_000);
    expect(deleted?.deleted_at).not.toBeNull();
    await expectResponsive(page);
    await context.close();
  });

  test("keuangan hanya melihat penjualan, marketing tidak bisa membuka laporan", async ({
    browser,
  }) => {
    const finance = await browser.newContext({ storageState: storageStateFor("finance") });
    const financePage = await finance.newPage();
    await financePage.goto("/portal/crm/laporan");
    await expect(financePage.getByRole("heading", { level: 2, name: "Penjualan" })).toBeVisible();
    await expect(financePage.getByRole("heading", { name: "Funnel per tahap" })).toHaveCount(0);
    await expect(financePage.getByRole("link", { name: "Biaya pemasaran" })).toHaveCount(0);
    await financePage.goto("/portal/crm/biaya-pemasaran");
    await expect(
      financePage.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await finance.close();

    const marketing = await browser.newContext({ storageState: storageStateFor("marketing") });
    const marketingPage = await marketing.newPage();
    await marketingPage.goto("/portal/crm");
    await expect(
      marketingPage
        .getByRole("navigation", { name: "Menu CRM" })
        .getByRole("link", { name: "Laporan" }),
    ).toHaveCount(0);
    await marketingPage.goto("/portal/crm/laporan");
    await expect(
      marketingPage.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await marketing.close();
  });
});
