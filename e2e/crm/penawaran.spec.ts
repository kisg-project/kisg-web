import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

const PRICE = 500_000_000;
const PROMO = 3_000_000;

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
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
  await Promise.all([
    adminClient().from("unit_settings").update({ booking_fee: 5_000_000 }).eq("id", true),
    adminClient()
      .from("sales_settings")
      .update({ dp_min_percent: 10, max_cash_bertahap_months: 12 })
      .eq("id", true),
  ]);
  const slug = `uji-penawaran-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id, name")
    .single();
  const block = `W${String(randomInt(100, 999))}`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block,
      number: "1",
      code: `${block}-1`,
      price: PRICE,
      status: "tersedia",
    })
    .select("id, code")
    .single();
  const leadName = `Calon Penawaran ${randomUUID().slice(0, 6)}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
      stage: "prospek",
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  const promoName = `Promo Penawaran ${randomUUID().slice(0, 6)}`;
  await adminClient()
    .from("sales_promos")
    .insert({
      name: promoName,
      kind: "nominal",
      amount: PROMO,
      project_id: project?.id ?? "",
      starts_on: wibDate(-1),
      ends_on: wibDate(30),
    });
  return {
    projectId: project?.id ?? "",
    projectName: project?.name ?? "",
    unitId: unit?.id ?? "",
    unitCode: unit?.code ?? "",
    leadId: lead?.id ?? "",
    leadName,
    promoName,
  };
}

test.describe("Simulasi pembayaran dan penawaran", () => {
  test("marketing membuat penawaran KPR dengan promo dari detail lead lalu mengunduh PDF", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "penawaran" });
    const data = await seed(marketing);
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/${data.leadId}`);
    const section = page.getByRole("region", { name: "Penawaran" });
    await expect(section.getByText("Belum ada penawaran")).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await section.getByRole("button", { name: `Simulasi dan penawaran ${data.leadName}` }).click();
    const dialog = page.getByRole("dialog", { name: `Simulasi dan penawaran ${data.leadName}` });
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(dialog.getByText("Pilih unit.")).toBeVisible();

    await dialog.getByRole("combobox", { name: "Unit" }).click();
    await page
      .getByRole("option", { name: `${data.unitCode}, ${data.projectName}, Rp 500.000.000` })
      .click();
    await expect(dialog.getByLabel("Uang muka (Rp)")).toHaveValue("50000000");
    await dialog.getByRole("combobox", { name: "Promo" }).click();
    await page.getByRole("option", { name: `${data.promoName}, Rp 3.000.000` }).click();
    await expect(dialog.getByLabel("Uang muka (Rp)")).toHaveValue("49700000");
    const preview = dialog.getByRole("region", { name: "Rincian simulasi" });
    await expect(preview.getByText("Rp 497.000.000")).toBeVisible();
    await expect(preview.getByText("Pencairan KPR bank")).toBeVisible();

    await dialog.getByLabel("Uang muka (Rp)").fill("1000000");
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(dialog.getByText(/^Uang muka minimal 10% dari harga/).first()).toBeVisible();
    await dialog.getByLabel("Uang muka (Rp)").fill("100000000");
    await dialog.getByLabel("Tenor KPR (tahun)").fill("20");
    await dialog.getByLabel("Catatan di penawaran (opsional)").fill("Harga khusus pameran.");
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(page.getByText("Penawaran tersimpan. PDF siap diunduh.")).toBeVisible();

    const { data: offer } = await adminClient()
      .from("sales_offers")
      .select(
        "number, payment_method, list_price, discount, final_price, booking_fee, down_payment, kpr_tenor_years, monthly_estimate, schedule, note, created_by",
      )
      .eq("lead_id", data.leadId)
      .single();
    expect(offer).toMatchObject({
      payment_method: "kpr",
      list_price: PRICE,
      discount: PROMO,
      final_price: PRICE - PROMO,
      booking_fee: 5_000_000,
      down_payment: 100_000_000,
      kpr_tenor_years: 20,
      note: "Harga khusus pameran.",
      created_by: marketing.id,
    });
    expect(offer?.number).toMatch(/^PNW\/KIS\/\d{4}\/\d{2}\/\d{4}$/);
    expect(offer?.monthly_estimate).toBeGreaterThan(0);
    expect(offer?.schedule).toEqual([
      expect.objectContaining({ kind: "booking_fee", amount: 5_000_000 }),
      expect.objectContaining({ kind: "uang_muka", amount: 95_000_000 }),
      expect.objectContaining({ kind: "pencairan_kpr", amount: 397_000_000, dueDate: null }),
    ]);
    const { data: lead } = await adminClient()
      .from("leads")
      .select("stage")
      .eq("id", data.leadId)
      .single();
    expect(lead?.stage).toBe("negosiasi");

    const number = offer?.number ?? "";
    const card = section.getByRole("listitem", { name: `Penawaran ${number}` });
    await expect(card.getByText("Berlaku")).toBeVisible();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const detail = page.getByRole("dialog", { name: `Penawaran ${number}` });
    await expect(detail.getByText("Harga khusus pameran.")).toBeVisible();
    const download = page.waitForEvent("download");
    await detail.getByRole("button", { name: `Unduh PDF ${number}` }).click();
    expect((await download).suggestedFilename()).toBe(
      `${number.replaceAll("/", "-").toLowerCase()}.pdf`,
    );
    await page.context().close();
  });

  test("simulasi cash bertahap dari stok unit menolak bulan di atas batas", async ({ browser }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "simulasi" });
    const data = await seed(marketing);
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/unit?proyek=${data.projectId}`);
    await page
      .getByRole("listitem", { name: `Unit ${data.unitCode}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    await page.getByRole("button", { name: `Simulasi bayar unit ${data.unitCode}` }).click();
    const dialog = page.getByRole("dialog", { name: `Simulasi bayar unit ${data.unitCode}` });
    await dialog.getByRole("combobox", { name: "Cara bayar" }).click();
    await page.getByRole("option", { name: "Cash bertahap" }).click();
    await dialog.getByLabel("Jumlah bulan").fill("24");
    await expect(dialog.getByText("Cash bertahap 1 sampai 12 bulan.")).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(dialog.getByText("Pilih lead.")).toBeVisible();
    await dialog.getByRole("combobox", { name: "Untuk lead" }).click();
    await page.getByRole("option", { name: data.leadName }).click();
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(dialog.getByText("Cash bertahap 1 sampai 12 bulan.").first()).toBeVisible();
    await dialog.getByLabel("Jumlah bulan").fill("6");
    await expect(
      dialog.getByRole("list", { name: "Rincian pembayaran" }).getByRole("listitem"),
    ).toHaveCount(7);
    await dialog.getByRole("button", { name: "Simpan penawaran" }).click();
    await expect(page.getByText("Penawaran tersimpan. PDF siap diunduh.")).toBeVisible();

    const { data: offer } = await adminClient()
      .from("sales_offers")
      .select("payment_method, months, down_payment, final_price, schedule")
      .eq("lead_id", data.leadId)
      .single();
    expect(offer).toMatchObject({
      payment_method: "cash_bertahap",
      months: 6,
      down_payment: 0,
      final_price: PRICE,
    });
    const lines = (offer?.schedule ?? []) as { kind: string; amount: number }[];
    expect(lines.filter((line) => line.kind === "angsuran")).toHaveLength(6);
    expect(lines.reduce((sum, line) => sum + line.amount, 0)).toBe(PRICE);
    await page.context().close();
  });
});
