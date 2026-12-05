"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendInviteEmail } from "@/features/notifications";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  agentActivationSchema,
  agentActiveSchema,
  agentIdSchema,
  agentSchema,
  agentSettingsSchema,
  cancelClaimSchema,
  extendClaimSchema,
  registerClaimSchema,
} from "./schemas";

const ownerClient = roleActionClient(["owner"]);
const agentClient = roleActionClient(["agen"]);
const claimManagerClient = roleActionClient(["owner", "marketing_manager"]);

function rpcError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "22023" || error.code === "42501") return new ActionError(error.message);
  return new Error(`${fallback}: ${error.message}`);
}

async function agentActivationLink(tokenHash: string, type: "invite" | "magiclink") {
  const params = new URLSearchParams({ token_hash: tokenHash, type, next: "/agen/aktivasi" });
  const agentHost = process.env.AGENT_HOST;
  if (agentHost) return `https://${agentHost}/auth/confirm?${params.toString()}`;
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const protocol = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${protocol}://${host}/agen/auth/confirm?${params.toString()}`;
}

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function inviterName(supabase: ServerClient, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return data?.full_name || "Owner KIS Group";
}

async function deliver(input: Parameters<typeof sendInviteEmail>[0]): Promise<boolean> {
  try {
    return (await sendInviteEmail(input)).sent;
  } catch (error) {
    console.error("Email undangan agen gagal dikirim", error);
    return false;
  }
}

function uniqueError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "23505") {
    return new ActionError("Nomor HP atau email sudah dipakai agen lain.");
  }
  return new Error(`${fallback}: ${error.message}`);
}

export const saveAgentSettingsAction = ownerClient
  .inputSchema(agentSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase
      .from("agent_settings")
      .update({
        enabled: parsedInput.enabled,
        claim_days: parsedInput.claimDays,
        updated_by: ctx.userId,
      })
      .eq("id", true);
    if (error) throw new Error(`Pengaturan agen gagal disimpan: ${error.message}`);
    return { enabled: parsedInput.enabled };
  });

export const saveAgentAction = ownerClient
  .inputSchema(agentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const profile = {
      kind: parsedInput.kind,
      name: parsedInput.name,
      office_name: parsedInput.kind === "kantor" ? parsedInput.officeName : null,
      phone: parsedInput.phone,
      email: parsedInput.email,
      address: parsedInput.address,
      agreement_number: parsedInput.agreementNumber,
      agreement_start: parsedInput.agreementStart,
      agreement_end: parsedInput.agreementEnd,
      note: parsedInput.note,
    };
    let agentId = parsedInput.id;
    if (agentId) {
      const { data: current } = await ctx.supabase
        .from("agents")
        .select("email, user_id")
        .eq("id", agentId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!current) throw new ActionError("Agen tidak ditemukan. Muat ulang halaman.");
      if (current.user_id && current.email !== parsedInput.email) {
        throw new ActionError("Email agen yang sudah diundang tidak bisa diubah.");
      }
      const { error } = await ctx.supabase.from("agents").update(profile).eq("id", agentId);
      if (error) throw uniqueError(error, "Agen gagal disimpan");
    } else {
      const { data, error } = await ctx.supabase
        .from("agents")
        .insert({ ...profile, created_by: ctx.userId })
        .select("id")
        .single();
      if (error) throw uniqueError(error, "Agen gagal ditambahkan");
      agentId = data.id;
    }
    const { error: financeError } = await ctx.supabase.from("agent_finance").upsert({
      agent_id: agentId,
      nik: parsedInput.nik,
      npwp: parsedInput.npwp,
      bank_name: parsedInput.bankName,
      account_number: parsedInput.accountNumber,
      account_name: parsedInput.accountName,
      updated_by: ctx.userId,
    });
    if (financeError) throw new Error(`Data rekening gagal disimpan: ${financeError.message}`);
    return { id: agentId };
  });

export const inviteAgentAction = ownerClient
  .inputSchema(agentIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: agent } = await ctx.supabase
      .from("agents")
      .select("id, name, email, user_id, is_active")
      .eq("id", parsedInput.agentId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!agent) throw new ActionError("Agen tidak ditemukan. Muat ulang halaman.");
    if (!agent.is_active) throw new ActionError("Aktifkan agen dulu sebelum mengirim undangan.");
    const admin = createSupabaseAdminClient();
    let tokenHash: string;
    let type: "invite" | "magiclink" = "invite";
    if (agent.user_id) {
      const { data: profile } = await admin
        .from("profiles")
        .select("activated_at")
        .eq("id", agent.user_id)
        .maybeSingle();
      if (profile?.activated_at) throw new ActionError("Akun agen ini sudah aktif.");
      let generated = await admin.auth.admin.generateLink({ type: "invite", email: agent.email });
      if (generated.error?.code === "email_exists") {
        generated = await admin.auth.admin.generateLink({ type: "magiclink", email: agent.email });
        type = "magiclink";
      }
      if (generated.error) throw new Error(`Undangan gagal dibuat: ${generated.error.message}`);
      tokenHash = generated.data.properties.hashed_token;
      await admin
        .from("profiles")
        .update({ invited_at: new Date().toISOString(), invited_by: ctx.userId })
        .eq("id", agent.user_id);
    } else {
      const { data, error } = await admin.auth.admin.generateLink({
        type: "invite",
        email: agent.email,
        options: { data: { full_name: agent.name } },
      });
      if (error) {
        if (error.code === "email_exists" || /already been registered/i.test(error.message)) {
          throw new ActionError("Email ini sudah dipakai akun lain. Ubah email agen dulu.");
        }
        throw new Error(`Undangan gagal dibuat: ${error.message}`);
      }
      const userId = data.user.id;
      const { error: rolesError } = await ctx.supabase.rpc("set_user_roles", {
        p_user: userId,
        p_roles: ["agen"],
        p_primary: "agen",
      });
      if (rolesError) {
        await admin.auth.admin.deleteUser(userId);
        throw new Error(`Role agen gagal disimpan: ${rolesError.message}`);
      }
      const { error: profileError } = await admin
        .from("profiles")
        .update({
          full_name: agent.name,
          invited_at: new Date().toISOString(),
          invited_by: ctx.userId,
          activated_at: null,
          needs_password: true,
        })
        .eq("id", userId);
      if (profileError) throw new Error(`Profil agen gagal disimpan: ${profileError.message}`);
      const { error: linkError } = await ctx.supabase
        .from("agents")
        .update({ user_id: userId })
        .eq("id", agent.id);
      if (linkError) throw new Error(`Akun agen gagal ditautkan: ${linkError.message}`);
      tokenHash = data.properties.hashed_token;
    }
    const link = await agentActivationLink(tokenHash, type);
    const emailed = await deliver({
      email: agent.email,
      name: agent.name,
      inviterName: await inviterName(ctx.supabase, ctx.userId),
      roles: ["agen"],
      link,
      variant: "agen",
    });
    return { email: agent.email, link, emailed };
  });

export const setAgentActiveAction = ownerClient
  .inputSchema(agentActiveSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: agent, error } = await ctx.supabase
      .from("agents")
      .update({ is_active: parsedInput.active })
      .eq("id", parsedInput.agentId)
      .is("deleted_at", null)
      .select("user_id")
      .maybeSingle();
    if (error) throw new Error(`Status agen gagal diubah: ${error.message}`);
    if (!agent) throw new ActionError("Agen tidak ditemukan. Muat ulang halaman.");
    if (agent.user_id) {
      const { error: activeError } = await ctx.supabase.rpc("set_user_active", {
        p_user: agent.user_id,
        p_active: parsedInput.active,
      });
      if (activeError) throw new Error(`Akun agen gagal diubah: ${activeError.message}`);
      const { error: banError } = await createSupabaseAdminClient().auth.admin.updateUserById(
        agent.user_id,
        { ban_duration: parsedInput.active ? "none" : "876000h" },
      );
      if (banError) throw new Error(`Sesi agen gagal diperbarui: ${banError.message}`);
    }
    return { active: parsedInput.active };
  });

export const activateAgentAction = agentClient
  .inputSchema(agentActivationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.auth.updateUser({ password: parsedInput.password });
    if (error && error.code !== "same_password") {
      throw new ActionError(
        error.code === "weak_password"
          ? "Password terlalu lemah. Pakai minimal 10 karakter dengan huruf besar, huruf kecil, dan angka."
          : "Password gagal disimpan. Coba lagi sebentar lagi.",
      );
    }
    const { error: profileError } = await ctx.supabase
      .from("profiles")
      .update({ phone: parsedInput.phone })
      .eq("id", ctx.userId);
    if (profileError) throw new Error(`Nomor HP gagal disimpan: ${profileError.message}`);
    const { error: activateError } = await createSupabaseAdminClient()
      .from("profiles")
      .update({ activated_at: new Date().toISOString(), needs_password: false })
      .eq("id", ctx.userId);
    if (activateError) throw new Error(`Aktivasi gagal disimpan: ${activateError.message}`);
    redirect("/agen");
  });

export const registerClaimAction = agentClient
  .inputSchema(registerClaimSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("agent_register_claim", {
      p_full_name: parsedInput.fullName,
      p_phone: parsedInput.phone,
      ...(parsedInput.projectId ? { p_project: parsedInput.projectId } : {}),
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
      p_consent: parsedInput.consent,
    });
    if (error) throw rpcError(error, "Konsumen gagal didaftarkan");
    return { claimId: data };
  });

export const extendClaimAction = claimManagerClient
  .inputSchema(extendClaimSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("extend_agent_claim", {
      p_claim: parsedInput.claimId,
      p_days: parsedInput.days,
    });
    if (error) throw rpcError(error, "Klaim gagal diperpanjang");
    return { until: data };
  });

export const cancelClaimAction = claimManagerClient
  .inputSchema(cancelClaimSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_agent_claim", {
      p_claim: parsedInput.claimId,
      p_reason: parsedInput.reason,
    });
    if (error) throw rpcError(error, "Klaim gagal dibatalkan");
    return { cancelled: true };
  });
