import { adminClient } from "../fixtures/supabase";
import { expect, storageStateFor, test } from "../fixtures/portal";

function thisMonth(): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  return `${today.slice(0, 7)}-01`;
}

test.describe("Biaya iklan Meta", () => {
  test("biaya per kampanye diambil worker, dihubungkan ke proyek, dan tampil di laporan", async ({
    request,
    browser,
  }) => {
    const { data: secret } = await adminClient().rpc("meta_worker_secret");
    const worker = await request.post("/api/cron/meta-outbox", {
      headers: { "x-worker-secret": secret ?? "" },
    });
    expect(worker.status()).toBe(200);

    const month = thisMonth();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("meta_campaign_spends")
              .select("spend")
              .eq("month", month)
              .eq("campaign_id", "960000000000002")
              .maybeSingle()
          ).data?.spend,
      )
      .toBe(750001);
    const { data: autoSpend } = await adminClient()
      .from("marketing_spends")
      .select("amount")
      .eq("month", month)
      .eq("is_auto", true)
      .eq("source", "meta_lead_ads")
      .is("deleted_at", null);
    expect((autoSpend ?? []).reduce((sum, row) => sum + row.amount, 0)).toBe(2250001);

    const { data: project } = await adminClient()
      .from("projects")
      .select("id, name")
      .eq("slug", "sejahtera-green-village")
      .single();
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm/meta");
    const campaigns = page.getByRole("list", { name: "Kampanye iklan" });
    await expect(campaigns.getByText("Kampanye Uji Brosur", { exact: true })).toBeVisible();
    await page.getByLabel("Proyek untuk Kampanye Uji Brosur").click();
    await page.getByRole("option", { name: project?.name ?? "" }).click();
    await expect(page.getByText("Proyek kampanye disimpan.")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("marketing_spends")
              .select("amount")
              .eq("month", month)
              .eq("is_auto", true)
              .eq("source", "meta_lead_ads")
              .eq("project_id", project?.id ?? "")
              .is("deleted_at", null)
              .maybeSingle()
          ).data?.amount,
      )
      .toBe(750001);

    await page.goto("/portal/crm/laporan");
    const report = page.getByRole("list", { name: "Laporan per kampanye" });
    await report.getByRole("button", { name: /Kampanye Uji Brosur/ }).click();
    const dialog = page.getByRole("dialog", { name: "Kampanye Uji Brosur" });
    await expect(dialog.getByText(project?.name ?? "")).toBeVisible();
    await expect(dialog.getByText("Lead masuk CRM")).toBeVisible();
    await context.close();
  });
});
