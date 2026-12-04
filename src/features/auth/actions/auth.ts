"use server";

import { redirect } from "next/navigation";
import { safeAgentPath } from "@/config/agen";
import { safeNextPath } from "@/config/portal";
import { hasPortalRole, type AppRole } from "@/config/roles";
import { env } from "@/env";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { ActionError, actionClient, authActionClient } from "@/lib/safe-action";
import { clientIp, hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AUTH_APP_PREFIX,
  forgotPasswordSchema,
  loginSchema,
  newPasswordSchema,
  resetWithCodeSchema,
} from "../schemas/auth";

const LOGIN_WINDOW = 15 * 60;

function safeCmsPath(next: string | undefined): string {
  return next && /^\/cms(\/[\w\-/]*)?$/.test(next) && !next.startsWith("/cms/login")
    ? next
    : "/cms";
}
const GENERIC_LOGIN_ERROR = "Email atau password salah.";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function agentLoginProblem(supabase: ServerClient, roles: AppRole[]): Promise<string | null> {
  if (!roles.includes("agen")) return "Akun ini bukan akun agen. Karyawan masuk lewat portal.";
  const [{ data: enabled }, { data: agent }] = await Promise.all([
    supabase.rpc("agent_portal_enabled"),
    supabase.from("agents").select("is_active").is("deleted_at", null).maybeSingle(),
  ]);
  if (!enabled) return "Portal agen sedang tidak aktif. Hubungi marketing KIS Group.";
  if (!agent?.is_active) return "Akun agen Anda tidak aktif. Hubungi marketing KIS Group.";
  return null;
}
const LOCKED_ERROR = "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.";

export const loginAction = actionClient.inputSchema(loginSchema).action(async ({ parsedInput }) => {
  const ip = await clientIp();
  const [ipAllowed, accountAllowed] = await Promise.all([
    hitRateLimit("login-ip", ip, LOGIN_WINDOW, 20),
    hitRateLimit("login-akun", parsedInput.email, LOGIN_WINDOW, 5),
  ]);
  if (!ipAllowed || !accountAllowed) throw new ActionError(LOCKED_ERROR);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsedInput.email,
    password: parsedInput.password,
  });
  if (error) throw new ActionError(GENERIC_LOGIN_ERROR);

  const { roles } = await loadAccountRoles(supabase, data.user.id);
  if (roles.length === 0) {
    await supabase.auth.signOut();
    throw new ActionError("Akun Anda tidak aktif. Hubungi owner.");
  }
  if (parsedInput.app === "cms") {
    if (!roles.includes("cms")) {
      await supabase.auth.signOut();
      throw new ActionError(
        "Akun ini tidak punya akses ke panel CMS. Masuk lewat portal karyawan.",
      );
    }
    redirect(safeCmsPath(parsedInput.next));
  }
  if (parsedInput.app === "agen") {
    const problem = await agentLoginProblem(supabase, roles);
    if (problem) {
      await supabase.auth.signOut();
      throw new ActionError(problem);
    }
    redirect(safeAgentPath(parsedInput.next));
  }
  if (!hasPortalRole(roles)) {
    await supabase.auth.signOut();
    throw new ActionError(
      roles.includes("agen")
        ? "Akun ini khusus portal agen. Masuk lewat halaman agen."
        : "Akun ini khusus panel CMS. Masuk lewat halaman CMS.",
    );
  }
  redirect(safeNextPath(parsedInput.next, roles));
});

export const forgotPasswordAction = actionClient
  .inputSchema(forgotPasswordSchema)
  .action(async ({ parsedInput }) => {
    const ip = await clientIp();
    const [ipAllowed, accountAllowed] = await Promise.all([
      hitRateLimit("reset-ip", ip, 60 * 60, 10),
      hitRateLimit("reset-akun", parsedInput.email, 60 * 60, 3),
    ]);
    if (!ipAllowed || !accountAllowed) {
      throw new ActionError("Terlalu banyak permintaan. Coba lagi dalam 1 jam.");
    }
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(parsedInput.email, {
      redirectTo: new URL(
        `${AUTH_APP_PREFIX[parsedInput.app]}/auth/confirm?next=${AUTH_APP_PREFIX[parsedInput.app]}/reset-password`,
        env.NEXT_PUBLIC_SITE_URL,
      ).toString(),
    });
    return { sent: true };
  });

export const resetPasswordWithCodeAction = actionClient
  .inputSchema(resetWithCodeSchema)
  .action(async ({ parsedInput }) => {
    const ip = await clientIp();
    const [ipAllowed, accountAllowed] = await Promise.all([
      hitRateLimit("reset-kode-ip", ip, 60 * 60, 20),
      hitRateLimit("reset-kode-akun", parsedInput.email, 60 * 60, 5),
    ]);
    if (!ipAllowed || !accountAllowed) {
      throw new ActionError("Terlalu banyak percobaan kode. Minta kode baru dalam 1 jam.");
    }
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email: parsedInput.email,
      token: parsedInput.code,
      type: "recovery",
    });
    if (error || !data.user) {
      throw new ActionError(
        "Kode salah atau sudah tidak berlaku. Periksa email, atau minta kode baru.",
      );
    }
    const { error: saveError } = await supabase.auth.updateUser({ password: parsedInput.password });
    if (saveError) {
      throw new ActionError(
        saveError.code === "same_password"
          ? "Password baru tidak boleh sama dengan password lama."
          : "Password gagal disimpan. Minta kode baru, lalu coba lagi.",
      );
    }
    if (parsedInput.app === "cms") redirect("/cms");
    if (parsedInput.app === "agen") redirect("/agen");
    const { roles } = await loadAccountRoles(supabase, data.user.id);
    redirect(safeNextPath(null, roles));
  });

export const updatePasswordAction = authActionClient
  .inputSchema(newPasswordSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.auth.updateUser({ password: parsedInput.password });
    if (error) {
      throw new ActionError(
        error.code === "same_password"
          ? "Password baru tidak boleh sama dengan password lama."
          : "Password gagal disimpan. Buka lagi tautan dari email, lalu coba lagi.",
      );
    }
    if (ctx.roles.includes("cms")) redirect("/cms");
    if (ctx.roles.includes("agen")) redirect("/agen");
    redirect(safeNextPath(null, ctx.roles));
  });
