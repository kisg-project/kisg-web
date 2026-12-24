"use server";

import { headers } from "next/headers";
import { brochureFor } from "@/config/brochures";
import { env } from "@/env";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { notifyLeadEntry } from "@/features/crm/server";
import { enqueueMetaEvent, flushMetaOutboxLater, metaConsentGiven, metaVisitor } from "@/lib/meta";
import { ActionError, actionClient } from "@/lib/safe-action";
import { clientIp, hashKey, hitRateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { normalizePhoneID } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";
import { leadFormSchema } from "../schemas/lead";

type SubmissionStatus = Database["public"]["Enums"]["submission_status"];
type FormKind = Database["public"]["Enums"]["form_kind"];

const SOURCE_DETAIL: Record<FormKind, string> = {
  minat: "Form minat website",
  kontak: "Form kontak website",
  brosur: "Form minta brosur website",
  landing_page: "Form landing page",
  karir: "Form lamaran",
  chat: "Chat website",
  buku_tamu: "Buku tamu show unit",
};

async function recordSubmission(input: {
  formKind: FormKind;
  status: SubmissionStatus;
  pagePath: string | undefined;
  ipHash: string;
  leadId?: string;
  landingPageId?: string | null;
  payload?: Record<string, unknown>;
}) {
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  await createSupabaseAdminClient()
    .from("form_submissions")
    .insert({
      form_kind: input.formKind,
      status: input.status,
      page_path: input.pagePath ?? null,
      ip_hash: input.ipHash,
      user_agent: userAgent,
      lead_id: input.leadId ?? null,
      landing_page_id: input.landingPageId ?? null,
      payload: (input.payload ??
        {}) as Database["public"]["Tables"]["form_submissions"]["Insert"]["payload"],
    });
}

export const submitLeadAction = actionClient
  .inputSchema(leadFormSchema)
  .action(async ({ parsedInput: input }) => {
    if (process.env.VERCEL_ENV === "preview") {
      throw new ActionError("Form tidak aktif di preview. Hubungi marketing lewat WhatsApp.");
    }

    const ip = await clientIp();
    const ipHash = hashKey(ip);
    const base = { formKind: input.formKind, pagePath: input.pagePath, ipHash };
    const brochureUrl = input.formKind === "brosur" ? brochureFor(input.projectSlug) : null;

    if (input.website) {
      await recordSubmission({ ...base, status: "ditolak_honeypot" });
      return { ok: true as const, brochureUrl, metaTracked: false };
    }

    const phone = normalizePhoneID(input.phone);
    if (!phone) throw new ActionError("Nomor HP tidak valid. Contoh: 0812 3456 7890.");

    const [ipAllowed, phoneAllowed] = await Promise.all([
      hitRateLimit("lead-ip", ip, 60 * 60, input.formKind === "buku_tamu" ? 120 : 10),
      hitRateLimit("lead-hp", phone, 60 * 60, 3),
    ]);
    if (!ipAllowed || !phoneAllowed) {
      await recordSubmission({ ...base, status: "ditolak_rate_limit" });
      throw new ActionError(
        "Terlalu banyak kiriman. Coba lagi dalam 1 jam atau hubungi kami lewat WhatsApp.",
      );
    }

    if (!(await verifyTurnstile(input.turnstileToken, ip))) {
      await recordSubmission({ ...base, status: "ditolak_turnstile" });
      throw new ActionError("Verifikasi keamanan gagal. Muat ulang halaman, lalu kirim lagi.");
    }

    const admin = createSupabaseAdminClient();
    let landing: { id: string; title: string; project_id: string } | null = null;
    if (input.formKind === "landing_page") {
      const pages = createSupabasePublicClient();
      const { data } = input.landingPageId
        ? await pages
            .from("landing_pages")
            .select("id, title, project_id, variant_key, variant_of")
            .eq("id", input.landingPageId)
            .maybeSingle()
        : { data: null };
      if (!data) {
        await recordSubmission({ ...base, status: "ditolak_validasi" });
        throw new ActionError("Halaman ini sudah tidak aktif. Hubungi marketing lewat WhatsApp.");
      }
      let title = data.title;
      if (data.variant_of && data.variant_key) {
        const { data: parent } = await pages
          .from("landing_pages")
          .select("title")
          .eq("id", data.variant_of)
          .maybeSingle();
        title = `${parent?.title ?? data.title} (varian ${data.variant_key.toUpperCase()})`;
      }
      landing = { id: data.id, title, project_id: data.project_id };
    }
    let projectId: string | null = landing?.project_id ?? null;
    if (!projectId && input.projectSlug) {
      const { data } = await admin
        .from("projects")
        .select("id")
        .eq("slug", input.projectSlug)
        .is("deleted_at", null)
        .maybeSingle();
      projectId = data?.id ?? null;
    }

    const note = [input.formKind === "brosur" ? "Minta brosur." : null, input.message]
      .filter(Boolean)
      .join(" ");

    const args = {
      p_full_name: input.fullName,
      p_phone: phone,
      p_email: input.email || null,
      p_project_id: projectId,
      p_unit_type_id: null,
      p_source_kind: landing
        ? "landing_page"
        : input.formKind === "buku_tamu"
          ? "walk_in"
          : "website",
      p_source_detail: landing ? `Landing page: ${landing.title}` : SOURCE_DETAIL[input.formKind],
      p_note: note || null,
      p_consent_text_version: PRIVACY_POLICY_VERSION,
    } as unknown as Database["public"]["Functions"]["upsert_lead"]["Args"];
    const { data: rows, error } = await admin.rpc("upsert_lead", args);
    const lead = rows?.[0];
    if (error || !lead) throw new Error(`Lead gagal disimpan: ${error?.message ?? "tanpa data"}`);
    if (lead.is_new && input.tracking?.referralCode) {
      await admin.rpc("attach_referral_from_form", {
        p_lead: lead.lead_id,
        p_code: input.tracking.referralCode,
      });
    }
    if (lead.is_new) await notifyLeadEntry(lead.lead_id);

    const tracking = input.tracking;
    if (tracking && Object.values(tracking).some(Boolean)) {
      await admin.from("utm_touchpoints").insert({
        lead_id: lead.lead_id,
        visitor_id: tracking.visitorId ?? null,
        utm_source: tracking.utmSource ?? null,
        utm_medium: tracking.utmMedium ?? null,
        utm_campaign: tracking.utmCampaign ?? null,
        utm_content: tracking.utmContent ?? null,
        utm_term: tracking.utmTerm ?? null,
        fbclid: tracking.fbclid ?? null,
        referrer: tracking.referrer ?? null,
        landing_path: tracking.landingPath ?? null,
        landing_page_id: landing?.id ?? null,
      });
    }

    await recordSubmission({
      ...base,
      status: "diterima",
      leadId: lead.lead_id,
      landingPageId: landing?.id ?? null,
      payload: { project: input.projectSlug ?? null, has_email: Boolean(input.email) },
    });

    let metaTracked = false;
    if (input.metaEventId && input.formKind !== "buku_tamu" && (await metaConsentGiven())) {
      metaTracked = await enqueueMetaEvent({
        name: "Lead",
        eventId: input.metaEventId,
        time: new Date(),
        source: "website",
        url: input.pagePath ? new URL(input.pagePath, env.NEXT_PUBLIC_SITE_URL).toString() : null,
        visitor: await metaVisitor(input.tracking?.fbclid),
        email: input.email || null,
        phone,
        externalId: lead.lead_id,
        leadId: lead.lead_id,
        customData: {
          content_name: SOURCE_DETAIL[input.formKind],
          ...(input.projectSlug
            ? { content_ids: [input.projectSlug], content_type: "product" }
            : {}),
        },
      }).catch((error: unknown) => {
        console.error("Event Lead Meta gagal diantrekan", error);
        return false;
      });
      flushMetaOutboxLater();
    }
    return { ok: true as const, brochureUrl, metaTracked };
  });
