import { randomInt, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

async function runWorker(request: APIRequestContext) {
  const { data: secret } = await adminClient().rpc("meta_worker_secret");
  const response = await request.post("/api/cron/meta-outbox", {
    headers: { "x-worker-secret": secret ?? "" },
  });
  expect(response.status()).toBe(200);
}

function digits(length: number): string {
  return Array.from({ length }, () => String(randomInt(0, 10))).join("");
}

function leadgenId(): string {
  return `91${digits(12)}1`;
}

test.describe("Sinkron Meta", () => {
  test("tahap CRM yang berubah menjadi event Conversion Leads dan terkirim", async ({
    request,
  }) => {
    await runWorker(request);
    const phone = `+62812${digits(8)}`;
    const metaLeadId = leadgenId();
    const { data: lead } = await adminClient()
      .from("leads")
      .insert({
        full_name: "Uji Conversion Leads",
        phone,
        email: "Uji.CRM@Contoh.id",
        source_kind: "meta_lead_ads",
        meta_lead_id: metaLeadId,
      })
      .select("id")
      .single();
    await adminClient()
      .from("leads")
      .update({ stage: "dihubungi" })
      .eq("id", lead?.id ?? "");

    const row = async () =>
      (
        await adminClient()
          .from("meta_event_outbox")
          .select("event_name, action_source, status, payload")
          .eq("lead_id", lead?.id ?? "")
          .maybeSingle()
      ).data;
    await expect.poll(async () => (await row())?.event_name).toBe("dihubungi");
    expect((await row())?.payload).toMatchObject({
      action_source: "system_generated",
      custom_data: { event_source: "crm", lead_event_source: "KIS CRM" },
      user_data: { lead_id: Number(metaLeadId) },
    });
    await runWorker(request);
    await expect.poll(async () => (await row())?.status).toBe("terkirim");
  });

  test("owner melihat event gagal, mengirim ulang, dan mengatur proyek form iklan", async ({
    browser,
  }) => {
    const eventId = `uji-sinkron-${randomUUID()}`;
    await adminClient()
      .from("meta_event_outbox")
      .insert({
        event_name: "Lead",
        event_id: eventId,
        event_time: new Date().toISOString(),
        action_source: "website",
        status: "gagal",
        attempts: 8,
        last_error: "Token akses kedaluwarsa.",
        payload: {
          event_name: "Lead",
          event_id: eventId,
          event_time: Math.floor(Date.now() / 1000),
          action_source: "website",
          user_data: { client_user_agent: "uji" },
        },
      });
    const formId = `92${digits(13)}`;
    const formName = `Form Uji Sinkron ${formId.slice(-4)}`;
    await adminClient().from("meta_lead_forms").insert({ form_id: formId, name: formName });

    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/crm");
    await page
      .getByRole("navigation", { name: "Menu CRM" })
      .getByRole("link", { name: "Sinkron Meta" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Sinkron Meta" })).toBeVisible();
    await expectNoA11yViolations(page);

    const failed = page.getByRole("list", { name: "Event gagal" });
    await failed
      .getByRole("button", { name: /Isi form/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: "Isi form" });
    await expect(dialog.getByText("Token akses kedaluwarsa.")).toBeVisible();
    await dialog.getByRole("button", { name: "Kirim ulang" }).click();
    await expect(page.getByText("Event dikirim ulang.")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("meta_event_outbox")
              .select("status")
              .eq("event_id", eventId)
              .single()
          ).data?.status,
      )
      .toBe("terkirim");

    const { data: project } = await adminClient()
      .from("projects")
      .select("id, name")
      .eq("slug", "sejahtera-green-village")
      .single();
    await page.getByLabel(`Proyek untuk ${formName}`).click();
    await page.getByRole("option", { name: project?.name ?? "" }).click();
    await expect(page.getByText("Proyek form iklan disimpan.")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("meta_lead_forms")
              .select("project_id")
              .eq("form_id", formId)
              .single()
          ).data?.project_id,
      )
      .toBe(project?.id);
    await context.close();
  });

  test("lead iklan yang gagal bisa diambil ulang sampai masuk CRM", async ({ browser }) => {
    const retriedId = leadgenId();
    await adminClient().from("meta_leadgen_events").insert({
      leadgen_id: retriedId,
      status: "gagal",
      attempts: 8,
      last_error: "Meta menjawab status 500.",
    });
    const context = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const page = await context.newPage();
    await page.goto("/portal/crm/meta");
    await page
      .getByRole("list", { name: "Lead iklan" })
      .getByRole("button", { name: new RegExp(`Lead ${retriedId}`) })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Meta menjawab status 500.")).toBeVisible();
    await dialog.getByRole("button", { name: "Ambil ulang" }).click();
    await expect(page.getByText("Lead iklan diambil ulang.")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from("meta_leadgen_events")
              .select("status")
              .eq("leadgen_id", retriedId)
              .single()
          ).data?.status,
      )
      .toBe("selesai");
    await context.close();
  });

  test("marketing tidak bisa membuka halaman sinkron", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    await page.goto("/portal/crm/meta");
    await expect(
      page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await page.goto("/portal/crm");
    await expect(page.getByRole("link", { name: "Sinkron Meta" })).toHaveCount(0);
    await context.close();
  });
});
