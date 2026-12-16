import { createHash, randomInt } from "node:crypto";
import type { Page } from "@playwright/test";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, test } from "../fixtures/portal";

const PIXEL_STUB = `
  window.__fbqCalls = window.__fbqCalls || [];
  (function () {
    var f = window.fbq;
    f.callMethod = function () { window.__fbqCalls.push(Array.prototype.slice.call(arguments)); };
    f.queue.forEach(function (args) { window.__fbqCalls.push(Array.prototype.slice.call(args)); });
    f.queue = [];
  })();
`;

type FbqCall = [string, string, Record<string, unknown>?, { eventID?: string }?];

async function stubPixel(page: Page): Promise<string[]> {
  const loads: string[] = [];
  await page.route("https://connect.facebook.net/**", (route) => {
    loads.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/javascript", body: PIXEL_STUB });
  });
  return loads;
}

async function pixelEvents(page: Page, name: string): Promise<FbqCall[]> {
  const calls = await page.evaluate(
    () => (window as unknown as { __fbqCalls?: unknown[] }).__fbqCalls ?? [],
  );
  return (calls as FbqCall[]).filter((call) => call[0] === "track" && call[1] === name);
}

async function outboxRow(eventId: string) {
  const { data } = await adminClient()
    .from("meta_event_outbox")
    .select("event_name, action_source, status, payload, lead_id, response")
    .eq("event_id", eventId)
    .maybeSingle();
  return data;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

test.describe("Persetujuan cookie dan Meta", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("banner muncul sekali, Tolak tidak memuat piksel, pilihan bisa diubah dari footer", async ({
    page,
  }) => {
    const loads = await stubPixel(page);
    await page.goto("/");
    const banner = page.getByRole("region", { name: "Persetujuan cookie" });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: "Kebijakan privasi" })).toHaveAttribute(
      "href",
      "/kebijakan-privasi",
    );
    await expectNoA11yViolations(page);

    await banner.getByRole("button", { name: "Tolak" }).click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(banner).toBeHidden();
    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === "kis_consent")?.value).toBe("tolak");
    expect(loads).toEqual([]);

    await page.getByRole("button", { name: "Pengaturan cookie" }).click();
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("button", { name: "Tolak" })).toBeFocused();
    await banner.getByRole("button", { name: "Terima" }).click();
    await expect(banner).toBeHidden();
    await expect.poll(() => loads.length).toBe(1);
    await expect.poll(async () => (await pixelEvents(page, "PageView")).length).toBe(1);
  });

  test("setelah Terima, kunjungan, lihat proyek, dan klik WhatsApp terkirim lewat piksel dan server dengan event_id sama", async ({
    page,
  }) => {
    await stubPixel(page);
    await page.goto("/");
    await page
      .getByRole("region", { name: "Persetujuan cookie" })
      .getByRole("button", { name: "Terima" })
      .click();
    await expect.poll(async () => (await pixelEvents(page, "PageView")).length).toBe(1);
    const pageViewId = (await pixelEvents(page, "PageView"))[0]?.[3]?.eventID ?? "";
    expect(pageViewId).toMatch(/^[0-9a-f-]{36}$/);
    await expect.poll(async () => (await outboxRow(pageViewId))?.status).toBe("terkirim");
    const pageView = await outboxRow(pageViewId);
    expect(pageView).toMatchObject({
      event_name: "PageView",
      action_source: "website",
      response: { events_received: expect.any(Number) },
    });
    expect(pageView?.payload).toMatchObject({
      event_name: "PageView",
      event_id: pageViewId,
      event_source_url: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/$/),
      user_data: { client_user_agent: expect.any(String) },
    });

    await page.goto("/proyek/sejahtera-green-village");
    await expect.poll(async () => (await pixelEvents(page, "ViewContent")).length).toBe(1);
    const [viewContent] = await pixelEvents(page, "ViewContent");
    expect(viewContent?.[2]).toEqual({
      content_ids: ["sejahtera-green-village"],
      content_type: "product",
    });
    const viewId = viewContent?.[3]?.eventID ?? "";
    await expect.poll(async () => (await outboxRow(viewId))?.event_name).toBe("ViewContent");
    expect((await outboxRow(viewId))?.payload).toMatchObject({
      custom_data: { content_ids: ["sejahtera-green-village"], content_type: "product" },
    });

    const popup = page.waitForEvent("popup");
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: /^WhatsApp/ })
      .click();
    await (await popup).close();
    await expect.poll(async () => (await pixelEvents(page, "Contact")).length).toBe(1);
    const contactId = (await pixelEvents(page, "Contact"))[0]?.[3]?.eventID ?? "";
    await expect.poll(async () => (await outboxRow(contactId))?.event_name).toBe("Contact");
  });

  test("form lead setelah Terima mengirim Lead dengan nomor dan email ter-hash", async ({
    page,
  }) => {
    await stubPixel(page);
    const digits = String(randomInt(10_000_000, 99_999_999));
    await page.goto("/proyek/sejahtera-green-village?fbclid=klikUji123");
    await page
      .getByRole("region", { name: "Persetujuan cookie" })
      .getByRole("button", { name: "Terima" })
      .click();
    const form = page.getByRole("form", { name: "Form minat" });
    await form.getByLabel("Nama").fill("Uji Meta Lead");
    await form.getByLabel("Nomor WhatsApp").fill(`0812${digits}`);
    await form.getByLabel("Email (opsional)").fill("Uji.Meta@Contoh.id");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Kirim" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Terima kasih" })).toBeVisible();

    await expect.poll(async () => (await pixelEvents(page, "Lead")).length).toBe(1);
    const leadId = (await pixelEvents(page, "Lead"))[0]?.[3]?.eventID ?? "";
    await expect.poll(async () => (await outboxRow(leadId))?.status).toBe("terkirim");
    const row = await outboxRow(leadId);
    const { data: lead } = await adminClient()
      .from("leads")
      .select("id")
      .eq("phone", `+62812${digits}`)
      .single();
    expect(row?.lead_id).toBe(lead?.id);
    expect(row?.payload).toMatchObject({
      event_name: "Lead",
      action_source: "website",
      user_data: {
        ph: [sha256(`62812${digits}`)],
        em: [sha256("uji.meta@contoh.id")],
        external_id: [sha256(lead?.id ?? "")],
        fbc: expect.stringMatching(/^fb\.1\.\d+\.klikUji123$/),
      },
      custom_data: { content_name: "Form minat website", content_ids: ["sejahtera-green-village"] },
    });
  });

  test("jadwal survei lewat Jaka mengirim Schedule sekali per percakapan", async ({ page }) => {
    await stubPixel(page);
    await page.goto("/");
    await page
      .getByRole("region", { name: "Persetujuan cookie" })
      .getByRole("button", { name: "Terima" })
      .click();
    await page.getByRole("button", { name: "Tanya Jaka" }).click();
    const chat = page.getByRole("dialog", { name: "Chat dengan Jaka" });
    await chat.getByLabel("Tulis pesan untuk Jaka").fill("Saya mau survei, uji serahkan");
    await chat.getByRole("button", { name: "Kirim pesan" }).click();
    await expect(chat.getByRole("link", { name: "Lanjut lewat WhatsApp" })).toBeVisible();
    await expect.poll(async () => (await pixelEvents(page, "Schedule")).length).toBe(1);
    const scheduleId = (await pixelEvents(page, "Schedule"))[0]?.[3]?.eventID ?? "";
    expect(scheduleId).toMatch(/^jadwal-survei-[0-9a-f-]{36}$/);
    await expect.poll(async () => (await outboxRow(scheduleId))?.event_name).toBe("Schedule");
    expect((await outboxRow(scheduleId))?.payload).toMatchObject({
      action_source: "website",
      custom_data: { content_name: "Jadwal survei lewat chat" },
      user_data: { client_user_agent: expect.any(String) },
    });
  });
  test("tanpa persetujuan server tidak mencatat event, worker menolak tanpa kunci", async ({
    request,
  }) => {
    const eventId = crypto.randomUUID();
    const ignored = await request.post("/api/meta/event", {
      data: { name: "PageView", eventId, url: "http://127.0.0.1:3000/" },
    });
    expect(ignored.status()).toBe(204);
    expect(await outboxRow(eventId)).toBeNull();

    const foreign = await request.post("/api/meta/event", {
      data: { name: "PageView", eventId, url: "https://contoh.id/" },
    });
    expect(foreign.status()).toBe(400);
    const invalid = await request.post("/api/meta/event", { data: { name: "Purchase" } });
    expect(invalid.status()).toBe(400);

    expect((await request.post("/api/cron/meta-outbox")).status()).toBe(401);
    const wrong = await request.post("/api/cron/meta-outbox", {
      headers: { "x-worker-secret": "salah" },
    });
    expect(wrong.status()).toBe(401);
    const { data: secret } = await adminClient().rpc("meta_worker_secret");
    const ok = await request.post("/api/cron/meta-outbox", {
      headers: { "x-worker-secret": secret ?? "" },
    });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true });
  });
});
