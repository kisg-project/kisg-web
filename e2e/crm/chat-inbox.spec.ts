import { randomUUID } from "node:crypto";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function openChat(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Tanya Jaka" }).click();
  const dialog = page.getByRole("dialog", { name: "Chat dengan Jaka" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function sendVisitor(dialog: Locator, text: string) {
  await dialog.getByLabel("Tulis pesan untuk Jaka").fill(text);
  await dialog.getByRole("button", { name: "Kirim pesan" }).click();
}

async function sessionOf(content: string): Promise<string | null> {
  const { data } = await adminClient()
    .from("chat_messages")
    .select("session_id")
    .eq("role", "user")
    .eq("content", content)
    .maybeSingle();
  return data?.session_id ?? null;
}

async function sessionState(id: string) {
  const { data } = await adminClient()
    .from("chat_sessions")
    .select("status, agent_id, handoff_summary")
    .eq("id", id)
    .single();
  return data;
}

async function rolesOf(id: string): Promise<string[]> {
  const { data } = await adminClient()
    .from("chat_messages")
    .select("role")
    .eq("session_id", id)
    .order("created_at");
  return (data ?? []).map((row) => row.role);
}

async function loginFresh(
  browser: Browser,
  user: TestUser,
  clientIp: string,
): Promise<BrowserContext> {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": clientIp } });
  const page = await context.newPage();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return context;
}

async function seedWaitingSession(): Promise<string> {
  const id = randomUUID();
  const { error } = await adminClient()
    .from("chat_sessions")
    .insert({ id, ip_hash: "uji-e2e", status: "diserahkan", handoff_summary: "Tanya cicilan." });
  if (error) throw new Error(error.message);
  const { error: messageError } = await adminClient()
    .from("chat_messages")
    .insert({ session_id: id, role: "user", content: `Halo marketing ${id.slice(0, 6)}` });
  if (messageError) throw new Error(messageError.message);
  return id;
}

test.describe("Inbox chat Jaka", () => {
  test("pengunjung diserahkan, manajer mengambil alih dan membalas, lalu chat dipindah dan dikembalikan ke Jaka", async ({
    browser,
    clientIp,
  }) => {
    const stamp = randomUUID().slice(0, 8);
    const marketing = await createPortalUser({ role: "marketing" });
    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto("/");
    const chat = await openChat(visitor);
    const log = chat.getByRole("log", { name: "Percakapan" });
    const first = `Saya mau survei, uji serahkan ${stamp}`;
    await sendVisitor(chat, first);
    await expect(log.getByRole("link", { name: "Lanjut lewat WhatsApp" })).toBeVisible();
    await expect.poll(() => sessionOf(first)).not.toBeNull();
    const sessionId = (await sessionOf(first)) ?? "";
    await expect.poll(async () => (await sessionState(sessionId))?.status).toBe("diserahkan");
    expect((await sessionState(sessionId))?.handoff_summary).toBe("Ingin jadwal survei unit.");

    const managerContext = await browser.newContext({
      storageState: storageStateFor("marketing_manager"),
    });
    const manager = await managerContext.newPage();
    await manager.goto(`/portal/crm/inbox?chat=${sessionId}`);
    await expect(manager.getByRole("heading", { level: 1, name: "Inbox chat" })).toBeVisible();
    const thread = manager.getByRole("dialog", { name: "Chat Pengunjung website" });
    await expect(thread.getByText("Ingin jadwal survei unit.")).toBeVisible();
    await expect(
      thread.getByRole("list", { name: "Isi percakapan" }).getByText(first).first(),
    ).toBeVisible();
    await expectNoA11yViolations(manager);

    await thread.getByRole("button", { name: "Ambil alih chat Pengunjung website" }).click();
    await expect(manager.getByText("Chat Anda pegang. Jaka berhenti menjawab.")).toBeVisible();
    await expect.poll(async () => (await sessionState(sessionId))?.status).toBe("dipegang");
    await expect(chat.getByText(/^Dibalas .+, marketing KIS$/)).toBeVisible();

    const reply = `Siap, unit masih ada. ${stamp}`;
    await thread.getByLabel("Balasan").fill(reply);
    await thread.getByRole("button", { name: "Kirim balasan" }).click();
    await expect(log.getByText(reply)).toBeVisible();
    await expect(
      thread.getByRole("list", { name: "Isi percakapan" }).getByText(reply),
    ).toBeVisible();

    const second = `Jam berapa saya bisa datang ${stamp}`;
    await sendVisitor(chat, second);
    await expect.poll(() => rolesOf(sessionId)).toEqual(["user", "assistant", "agent", "user"]);
    await expect(log.getByText(`Pertanyaan Anda: ${second}`, { exact: false })).toHaveCount(0);
    await expect(
      thread.getByRole("list", { name: "Isi percakapan" }).getByText(second),
    ).toBeVisible();

    await thread.getByRole("combobox", { name: "Marketing tujuan" }).click();
    await manager.getByRole("option", { name: marketing.fullName }).click();
    await thread.getByRole("button", { name: "Pindahkan" }).click();
    await expect(manager.getByText("Chat dipindahkan.")).toBeVisible();
    await expect.poll(async () => (await sessionState(sessionId))?.agent_id).toBe(marketing.id);
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("kind")
          .eq("user_id", marketing.id)
          .eq("kind", "chat_menunggu");
        return data?.length ?? 0;
      })
      .toBe(1);
    await expect(chat.getByText("Dibalas Uji marketing, marketing KIS")).toBeVisible();
    await managerContext.close();

    const marketingContext = await loginFresh(browser, marketing, clientIp);
    const marketingPage = marketingContext.pages()[0] ?? (await marketingContext.newPage());
    await marketingPage.goto(`/portal/crm/inbox?chat=${sessionId}`);
    const own = marketingPage.getByRole("dialog", { name: "Chat Pengunjung website" });
    const followUp = `Besok jam 10 bisa, Kak. ${stamp}`;
    await own.getByLabel("Balasan").fill(followUp);
    await own.getByRole("button", { name: "Kirim balasan" }).click();
    await expect(log.getByText(followUp)).toBeVisible();
    await expect(log.getByText("Uji marketing, marketing KIS").first()).toBeVisible();

    await own.getByRole("button", { name: "Kembalikan ke Jaka" }).click();
    await expect(marketingPage.getByText("Chat kembali dijawab Jaka.")).toBeVisible();
    await expect.poll(async () => (await sessionState(sessionId))?.status).toBe("aktif");
    await expect(chat.getByText("Asisten virtual KIS Group", { exact: true })).toBeVisible();
    await marketingContext.close();
    await visitorContext.close();
  });

  test("marketing yang belum clock in tidak bisa mengambil alih, role lain ditolak", async ({
    browser,
    clientIp,
    request,
  }) => {
    const sessionId = await seedWaitingSession();
    const marketing = await createPortalUser({ role: "marketing" });
    const context = await loginFresh(browser, marketing, clientIp);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`/portal/crm/inbox?chat=${sessionId}`);
    await expect(page.getByText("Clock in dulu untuk mengambil alih chat.")).toBeVisible();
    const thread = page.getByRole("dialog", { name: "Chat Pengunjung website" });
    await expect(thread.getByText("Tanya cicilan.")).toBeVisible();
    await expect(thread.getByRole("button", { name: /Ambil alih/ })).toHaveCount(0);
    await expect(thread.getByLabel("Balasan")).toHaveCount(0);
    await thread.getByRole("button", { name: "Tutup" }).click();
    await expectNoA11yViolations(page);
    await context.close();

    const supervisor = await browser.newContext({
      storageState: storageStateFor("site_supervisor"),
    });
    const other = await supervisor.newPage();
    await other.goto("/portal/crm/inbox");
    await expect(
      other.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
    ).toBeVisible();
    await supervisor.close();

    const invalid = await request.get("/api/chat?session=bukan-uuid");
    expect(invalid.status()).toBe(400);
    const sync = await request.get(`/api/chat?session=${sessionId}`);
    expect(sync.status()).toBe(200);
    expect(await sync.json()).toEqual({ status: "diserahkan", agentName: null, messages: [] });
  });

  test("menu CRM membuka inbox dan saringan percakapan", async ({ browser, clientIp }) => {
    const marketing = await createPortalUser({ role: "marketing" });
    const context = await loginFresh(browser, marketing, clientIp);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto("/portal/crm/inbox?tampil=semua");
    await expect(page.getByRole("link", { name: "Semua 14 hari" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.goto("/portal/crm");
    await page.getByRole("link", { name: "Inbox chat" }).click();
    await expect(page).toHaveURL(/\/portal\/crm\/inbox$/);
    await expect(page.getByRole("heading", { level: 1, name: "Inbox chat" })).toBeVisible();
    await context.close();
  });
});
