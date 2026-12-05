import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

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

async function seed(marketing: TestUser) {
  const slug = `uji-pindah-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id")
    .single();
  const block = `W${String(randomInt(100, 999))}`;
  const { data: units } = await adminClient()
    .from("units")
    .insert([
      {
        project_id: project?.id ?? "",
        block,
        number: "1",
        code: `${block}-1`,
        price: 500_000_000,
        status: "booking",
      },
      {
        project_id: project?.id ?? "",
        block,
        number: "2",
        code: `${block}-2`,
        price: 560_000_000,
        status: "tersedia",
      },
    ])
    .select("id, code")
    .order("code");
  const [oldUnit, newUnit] = units ?? [];
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: `Pembeli Pindah ${randomUUID().slice(0, 6)}`,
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
      unit_id: oldUnit?.id ?? "",
      project_id: project?.id ?? "",
      marketing_id: marketing.id,
      list_price: 500_000_000,
      final_price: 500_000_000,
      payment_method: "kpr",
      booking_fee: 5_000_000,
      booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
      booking_fee_status: "terverifikasi",
      status: "booking",
    })
    .select("id, code")
    .single();
  return {
    dealId: deal?.id ?? "",
    code: deal?.code ?? "",
    oldUnitId: oldUnit?.id ?? "",
    newUnitId: newUnit?.id ?? "",
    newUnitCode: newUnit?.code ?? "",
  };
}

test.describe("Pindah unit", () => {
  test("marketing mengajukan pindah unit, owner menyetujui, booking baru membawa uang masuk", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "pindah" });
    const data = await seed(marketing);

    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/booking/${data.dealId}`);
    const section = page.getByRole("region", { name: "Pindah unit" });
    await section.getByRole("button", { name: `Ajukan pindah unit ${data.code}` }).click();
    const dialog = page.getByRole("dialog", { name: `Ajukan pindah unit ${data.code}` });
    await dialog.getByRole("button", { name: "Ajukan pindah unit" }).click();
    await expect(dialog.getByText("Pilih unit tujuan.")).toBeVisible();
    await dialog.getByRole("combobox", { name: "Unit tujuan" }).click();
    await page.getByRole("option", { name: new RegExp(`^${data.newUnitCode},`) }).click();
    await dialog
      .getByLabel("Alasan pindah unit")
      .fill("Konsumen ingin unit yang lebih dekat taman.");
    await dialog.getByRole("button", { name: "Ajukan pindah unit" }).click();
    await expect(page.getByText("Pindah unit diajukan untuk persetujuan.")).toBeVisible();
    const item = section.getByRole("listitem", { name: `Pindah ke ${data.newUnitCode}` });
    await expect(item.getByText("Menunggu persetujuan")).toBeVisible();
    await expect(item.getByText(/uang terbawa Rp 5\.000\.000/)).toBeVisible();
    await expectNoA11yViolations(page);

    const owner = await createPortalUser({ role: "owner", prefix: "owner-pindah" });
    const ownerPage = await login(browser, owner, true);
    await ownerPage.goto("/portal/persetujuan");
    const card = ownerPage.getByRole("listitem", { name: `Pindah unit ${data.code}` });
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

    const { data: request } = await adminClient()
      .from("transfer_requests")
      .select("new_deal_id")
      .eq("deal_id", data.dealId)
      .single();
    const [{ data: oldDeal }, { data: newDeal }, { data: units }] = await Promise.all([
      adminClient().from("deals").select("status").eq("id", data.dealId).single(),
      adminClient()
        .from("deals")
        .select("status, unit_id, booking_fee, booking_fee_status, final_price")
        .eq("id", request?.new_deal_id ?? "")
        .single(),
      adminClient().from("units").select("id, status").in("id", [data.oldUnitId, data.newUnitId]),
    ]);
    expect(oldDeal?.status).toBe("batal");
    expect(newDeal).toEqual({
      status: "booking",
      unit_id: data.newUnitId,
      booking_fee: 5_000_000,
      booking_fee_status: "terverifikasi",
      final_price: 560_000_000,
    });
    expect(units).toContainEqual({ id: data.oldUnitId, status: "tersedia" });
    expect(units).toContainEqual({ id: data.newUnitId, status: "booking" });

    await page.reload();
    await section.getByRole("link", { name: "Buka booking baru" }).click();
    await expect(page).toHaveURL(`/portal/crm/booking/${request?.new_deal_id ?? ""}`);
    await page.context().close();
  });
});
