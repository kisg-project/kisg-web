import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PRICE = 500_000_000;

async function login(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function seed() {
  const marketing = await createPortalUser({ role: "marketing", prefix: "komisi-tim" });
  const leader = await createPortalUser({ role: "marketing_manager", prefix: "ketua-komisi" });
  const { data: team } = await adminClient()
    .from("teams")
    .insert({
      name: `Tim Komisi ${randomUUID().slice(0, 6)}`,
      kind: "marketing",
      leader_id: leader.id,
    })
    .select("id")
    .single();
  await adminClient()
    .from("team_members")
    .insert([
      { team_id: team?.id ?? "", user_id: marketing.id },
      { team_id: team?.id ?? "", user_id: leader.id },
    ]);
  const slug = `uji-komisi-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id, name")
    .single();
  const block = `K${String(randomInt(100, 999))}`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block,
      number: "1",
      code: `${block}-1`,
      price: PRICE,
      status: "booking",
    })
    .select("id, code")
    .single();
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: `Pembeli Komisi ${randomUUID().slice(0, 6)}`,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
      stage: "booking_fee",
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  return {
    marketing,
    leader,
    projectId: project?.id ?? "",
    projectName: project?.name ?? "",
    unitId: unit?.id ?? "",
    leadId: lead?.id ?? "",
  };
}

async function createDeal(data: Awaited<ReturnType<typeof seed>>) {
  const { data: deal } = await adminClient()
    .from("deals")
    .insert({
      lead_id: data.leadId,
      unit_id: data.unitId,
      project_id: data.projectId,
      marketing_id: data.marketing.id,
      list_price: PRICE,
      final_price: PRICE,
      payment_method: "kpr",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
    })
    .select("id, code")
    .single();
  await adminClient()
    .from("deals")
    .update({ status: "spr" })
    .eq("id", deal?.id ?? "");
  return { id: deal?.id ?? "", code: deal?.code ?? "" };
}

test.describe("Komisi tim", () => {
  test("owner mengatur skema, termin uang muka cair setelah konsumen bayar, keuangan mentransfer", async ({
    browser,
  }) => {
    const data = await seed();
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/komisi");
    await expect(owner.getByRole("heading", { name: "Komisi tim", level: 1 })).toBeVisible();
    await expectNoA11yViolations(owner);
    await expectResponsive(owner);

    await owner.getByRole("button", { name: "Tambah skema" }).click();
    const dialog = owner.getByRole("dialog", { name: "Tambah skema komisi tim" });
    await dialog.getByRole("combobox", { name: "Proyek" }).click();
    await owner.getByRole("option", { name: data.projectName }).click();
    await dialog.getByRole("button", { name: "Simpan skema" }).click();
    await expect(dialog.getByText("Isi persen komisi, 0,01 sampai 20.")).toBeVisible();
    await dialog.getByLabel("Komisi (%)").fill("2,5");
    await dialog.getByRole("button", { name: "Simpan skema" }).click();
    await expect(owner.getByText("Skema komisi tim ditambahkan.")).toBeVisible();
    await expect(
      owner.getByRole("listitem", { name: `Skema Marketing, ${data.projectName}` }),
    ).toContainText("2,5% dari harga, 50% cair setelah konsumen bayar 10%");

    const deal = await createDeal(data);
    const { data: rows } = await adminClient()
      .from("sales_commissions")
      .select("role, user_id, status, gross")
      .eq("deal_id", deal.id)
      .order("role");
    expect(rows).toEqual([
      { role: "marketing", user_id: data.marketing.id, status: "berjalan", gross: 12_500_000 },
      { role: "manajer", user_id: data.leader.id, status: "perlu_harga", gross: null },
    ]);

    const label = `${deal.code} marketing`;
    await owner.reload();
    const card = owner.getByRole("listitem", { name: `Komisi ${label}` });
    await expect(card.getByText("Berjalan")).toBeVisible();
    await expect(
      owner
        .getByRole("listitem", { name: `Komisi ${deal.code} ketua tim` })
        .getByText("Belum ada skema"),
    ).toBeVisible();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const detail = owner.getByRole("dialog", { name: `Komisi ${label}` });
    const first = detail.getByRole("listitem", { name: `Termin uang muka ${label}` });
    await expect(first.getByText("Menunggu pembayaran konsumen")).toBeVisible();
    await expect(
      first.getByText(/Rp 6\.250\.000, cair setelah konsumen bayar 10% dari harga/),
    ).toBeVisible();
    await expect(first.getByRole("button", { name: /^Setujui/ })).toHaveCount(0);

    await adminClient().from("payment_schedules").insert({
      deal_id: deal.id,
      seq: 1,
      kind: "uang_muka",
      label: "Uang muka",
      amount: 50_000_000,
      paid_amount: 50_000_000,
      status: "lunas",
    });
    await expect
      .poll(async () => {
        const { data: payout } = await adminClient()
          .from("sales_commission_payouts")
          .select("status, commission:sales_commissions!inner(deal_id, role)")
          .eq("commission.deal_id", deal.id)
          .eq("commission.role", "marketing")
          .eq("stage", "uang_muka")
          .single();
        return payout?.status;
      })
      .toBe("siap");

    await owner.reload();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    await first.getByRole("button", { name: `Setujui termin uang muka ${label}` }).click();
    await owner
      .getByRole("dialog", { name: `Setujui termin uang muka ${label}?` })
      .getByRole("button", { name: "Ya, setujui" })
      .click();
    await expect(owner.getByText("Termin disetujui.")).toBeVisible();
    await ownerContext.close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/komisi");
    await expect(finance.getByRole("button", { name: "Tambah skema" })).toHaveCount(0);
    await finance
      .getByRole("listitem", { name: `Komisi ${label}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const payItem = finance
      .getByRole("dialog", { name: `Komisi ${label}` })
      .getByRole("listitem", { name: `Termin uang muka ${label}` });
    await payItem.getByRole("button", { name: `Catat transfer termin uang muka ${label}` }).click();
    const pay = finance.getByRole("dialog", { name: `Catat transfer termin uang muka ${label}` });
    await pay.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(pay.getByText("Unggah bukti transfer dulu.")).toBeVisible();
    await pay.getByLabel("Nomor referensi (opsional)").fill("TRF-KOMISI-1");
    await pay.getByLabel("File bukti transfer").setInputFiles({
      name: "bukti.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await pay.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(finance.getByText("Pembayaran komisi tercatat.")).toBeVisible();
    await financeContext.close();

    const { data: paid } = await adminClient()
      .from("sales_commission_payouts")
      .select(
        "status, amount, transfer_ref, proof_path, commission:sales_commissions!inner(deal_id, role)",
      )
      .eq("commission.deal_id", deal.id)
      .eq("commission.role", "marketing")
      .eq("stage", "uang_muka")
      .single();
    expect(paid).toMatchObject({
      status: "dibayar",
      amount: 6_250_000,
      transfer_ref: "TRF-KOMISI-1",
    });
    expect(paid?.proof_path).toMatch(new RegExp(`^${deal.id}/komisi-`));
    const { data: notices } = await adminClient()
      .from("notifications")
      .select("kind")
      .eq("user_id", data.marketing.id)
      .in("kind", ["komisi_tim_disetujui", "komisi_tim_dibayar"]);
    expect((notices ?? []).map((item) => item.kind).sort()).toEqual([
      "komisi_tim_dibayar",
      "komisi_tim_disetujui",
    ]);

    const marketing = await login(browser, data.marketing);
    await marketing.goto("/portal/crm/komisi");
    const list = marketing.getByRole("list", { name: "Daftar komisi tim" });
    await expect(list.getByRole("listitem", { name: /^Komisi / })).toHaveCount(1);
    await expect(list.getByRole("listitem", { name: `Komisi ${label}` })).toBeVisible();
    await expect(marketing.getByRole("button", { name: "Tambah skema" })).toHaveCount(0);
    await marketing.context().close();
  });

  test("booking batal membatalkan termin yang belum dibayar", async ({ browser }) => {
    const data = await seed();
    await adminClient().from("sales_commission_schemes").insert({
      role: "marketing",
      project_id: data.projectId,
      basis: "nominal",
      amount: 3_000_000,
      first_share: 50,
      first_trigger_percent: 10,
    });
    const deal = await createDeal(data);
    await adminClient()
      .from("deals")
      .update({ status: "batal", cancel_reason: "Konsumen mundur." })
      .eq("id", deal.id);

    const page = await login(browser, data.marketing);
    await page.goto("/portal/crm/komisi");
    const label = `${deal.code} marketing`;
    const card = page.getByRole("listitem", { name: `Komisi ${label}` });
    await expect(card.getByText("Batal")).toBeVisible();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const detail = page.getByRole("dialog", { name: `Komisi ${label}` });
    await expect(
      detail.getByRole("listitem", { name: `Termin akad ${label}` }).getByText("Konsumen mundur."),
    ).toBeVisible();
    await page.context().close();
  });
});
