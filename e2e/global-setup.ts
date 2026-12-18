import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { FullConfig } from "@playwright/test";
import { createClient, REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import { APP_ROLES } from "../src/config/roles";
import { createPortalUser, type TestUser } from "./factories/users";
import { consentCookie } from "./fixtures/consent";
import { AUTH_DIR, storageStateFor } from "./fixtures/portal";
import { adminClient, sessionCookies, supabaseUrl } from "./fixtures/supabase";

const WARM_TIMEOUT = 90_000;

async function warmRealtime(user: TestUser): Promise<void> {
  const admin = adminClient();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("SUPABASE_PUBLISHABLE_KEY belum diisi.");
  const client = createClient(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: session, error: signInError } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (signInError) throw new Error(`Pemanasan realtime gagal masuk: ${signInError.message}`);
  await client.realtime.setAuth(session.session.access_token);
  const state = { received: false };
  const channel = client
    .channel(`pemanasan-${randomUUID()}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
      () => {
        state.received = true;
      },
    );
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) resolve();
      else if (
        status === REALTIME_SUBSCRIBE_STATES.CHANNEL_ERROR ||
        status === REALTIME_SUBSCRIBE_STATES.TIMED_OUT
      ) {
        reject(error ?? new Error(`Realtime lokal gagal tersambung: ${status}`));
      }
    });
  });
  const deadline = Date.now() + WARM_TIMEOUT;
  try {
    while (!state.received && Date.now() < deadline) {
      const { error } = await admin
        .from("profiles")
        .update({ full_name: user.fullName })
        .eq("id", user.id);
      if (error) throw new Error(`Pemanasan realtime gagal: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } finally {
    await client.removeChannel(channel);
  }
  if (!state.received) throw new Error("Realtime lokal belum mengirim perubahan database.");
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  if (process.env.E2E_SUPABASE !== "1") return;

  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("baseURL Playwright belum diatur.");

  await mkdir(AUTH_DIR, { recursive: true });
  const users = await Promise.all(
    APP_ROLES.map(async (role) => {
      const user = await createPortalUser({ role, prefix: `sesi-${role.replaceAll("_", "-")}` });
      const cookies = await sessionCookies(user.email, user.password, baseURL);
      await writeFile(
        storageStateFor(role),
        JSON.stringify({ cookies: [...cookies, consentCookie(baseURL)], origins: [] }),
      );
      return user;
    }),
  );
  const first = users[0];
  if (first) await warmRealtime(first);
}
