import { createHmac, randomInt } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { adminClient } from "../fixtures/supabase";
import { expect, storageStateFor, test } from "../fixtures/portal";

const APP_SECRET = process.env.META_APP_SECRET ?? "rahasia-aplikasi-meta-uji";
const VERIFY_TOKEN = process.env.META_WEBHOOK_VERIFY_TOKEN ?? "token-verifikasi-meta-uji";
const WEBHOOK = "/api/webhooks/meta/leadgen";

function leadgenId(suffix = ""): string {
  const base = `91${String(randomInt(100_000_000, 999_999_999))}${String(randomInt(1000, 9999))}`;
  return suffix ? base.slice(0, base.length - suffix.length) + suffix : base;
}

function webhookBody(id: string): string {
  return JSON.stringify({
    object: "page",
    entry: [
      {
        id: "930000000000001",
        time: Math.floor(Date.now() / 1000),
        changes: [
          {
            field: "leadgen",
            value: {
              leadgen_id: id,
              form_id: "920000000000777",
              page_id: "930000000000001",
              ad_id: "940000000000001",
              created_time: Math.floor(Date.now() / 1000),
            },
          },
        ],
      },
    ],
  });
}

function signature(body: string, secret = APP_SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function sendWebhook(request: APIRequestContext, body: string, sig = signature(body)) {
  return request.post(WEBHOOK, {
    data: Buffer.from(body),
    headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sig },
  });
}

async function leadgenEvent(id: string) {
  const { data } = await adminClient()
    .from("meta_leadgen_events")
    .select("status, last_error, lead_id")
    .eq("leadgen_id", id)
    .maybeSingle();
  return data;
}

test.describe("Webhook Lead Ads Meta", () => {
  test("verifikasi langganan hanya dengan token yang benar", async ({ request }) => {
    const ok = await request.get(
      `${WEBHOOK}?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=tantangan123`,
    );
    expect(ok.status()).toBe(200);
    expect(await ok.text()).toBe("tantangan123");
    const wrong = await request.get(
      `${WEBHOOK}?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=tantangan123`,
    );
    expect(wrong.status()).toBe(403);
  });

  test("tanda tangan salah ditolak 401 dan tidak menyimpan apa pun", async ({ request }) => {
    const id = leadgenId();
    const body = webhookBody(id);
    expect(
      (await sendWebhook(request, body, signature(body, "rahasia-lain-yang-salah"))).status(),
    ).toBe(401);
    expect((await request.post(WEBHOOK, { data: body })).status()).toBe(401);
    expect(await leadgenEvent(id)).toBeNull();
  });

  test("lead iklan masuk CRM dengan sumber, nama form, dan jejak iklan, tanpa dobel", async ({
    request,
    browser,
  }) => {
    const id = leadgenId();
    const body = webhookBody(id);
    const first = await sendWebhook(request, body);
    expect(first.status()).toBe(200);
    expect(await first.text()).toBe("ok");
    await expect.poll(async () => (await leadgenEvent(id))?.status).toBe("selesai");
    expect((await sendWebhook(request, body)).status()).toBe(200);

    const tail = id.slice(-9);
    const { data: leads } = await adminClient()
      .from("leads")
      .select("id, full_name, phone, email, source_kind, source_detail, note, consent_text_version")
      .eq("meta_lead_id", id);
    expect(leads).toHaveLength(1);
    const lead = leads?.[0];
    expect(lead).toMatchObject({
      full_name: `Uji Lead Iklan ${tail.slice(-4)}`,
      phone: `+6281${tail}`,
      email: `lead${tail}@contoh.id`,
      source_kind: "meta_lead_ads",
      source_detail: "Meta Lead Ads: Form Uji Green Village",
      note: "Kapan rencana beli: 3 bulan lagi",
      consent_text_version: "meta-lead-ads",
    });
    expect((await leadgenEvent(id))?.lead_id).toBe(lead?.id);

    const { data: touches } = await adminClient()
      .from("utm_touchpoints")
      .select("utm_source, utm_medium, utm_campaign, utm_content")
      .eq("lead_id", lead?.id ?? "");
    expect(touches).toEqual([
      {
        utm_source: "instagram",
        utm_medium: "lead_ads",
        utm_campaign: "960000000000001",
        utm_content: "940000000000001",
      },
    ]);
    const { data: form } = await adminClient()
      .from("meta_lead_forms")
      .select("name")
      .eq("form_id", "920000000000777")
      .single();
    expect(form?.name).toBe("Form Uji Green Village");

    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto(`/portal/crm/${lead?.id ?? ""}`);
    await expect(page.getByText("Iklan Meta, Meta Lead Ads: Form Uji Green Village")).toBeVisible();
    await context.close();
  });

  test("nomor HP tidak valid dari Meta ditandai gagal tanpa membuat lead", async ({ request }) => {
    const id = leadgenId("000");
    expect((await sendWebhook(request, webhookBody(id))).status()).toBe(200);
    await expect.poll(async () => (await leadgenEvent(id))?.status).toBe("gagal");
    expect((await leadgenEvent(id))?.last_error).toBe("Nomor HP dari Meta tidak valid.");
    const { count } = await adminClient()
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("meta_lead_id", id);
    expect(count).toBe(0);
  });

  test("isi yang bukan JSON halaman ditolak", async ({ request }) => {
    const body = JSON.stringify({ object: "user", entry: [] });
    expect((await sendWebhook(request, body)).status()).toBe(400);
    expect((await sendWebhook(request, "bukan json")).status()).toBe(400);
  });
});
