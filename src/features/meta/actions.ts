"use server";

import { after } from "next/server";
import { META_SYNC_ROLES } from "@/config/meta";
import { notifyLeadEntry } from "@/features/crm/server";
import { flushMetaOutboxLater, processMetaLeads } from "@/lib/meta";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { metaCampaignProjectSchema, metaFormProjectSchema, metaRetrySchema } from "./schemas";

const syncClient = roleActionClient(META_SYNC_ROLES);

function syncError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "P0002") {
    return new ActionError(error.message);
  }
  return new Error(`${fallback}: ${error.message}`);
}

export const retryMetaEventAction = syncClient
  .inputSchema(metaRetrySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("retry_meta_event", { p_event: parsedInput.id });
    if (error) throw syncError(error, "Event Meta gagal dikirim ulang");
    flushMetaOutboxLater();
    return { id: parsedInput.id };
  });

export const retryMetaLeadAction = syncClient
  .inputSchema(metaRetrySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("retry_meta_leadgen", { p_event: parsedInput.id });
    if (error) throw syncError(error, "Lead iklan gagal diambil ulang");
    after(async () => {
      try {
        await processMetaLeads(notifyLeadEntry);
      } catch (cause) {
        console.error("Lead iklan gagal diproses", cause);
      }
    });
    return { id: parsedInput.id };
  });

export const setMetaFormProjectAction = syncClient
  .inputSchema(metaFormProjectSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_meta_form_project", {
      p_form_id: parsedInput.formId,
      p_project: parsedInput.projectId as string,
    });
    if (error) throw syncError(error, "Proyek form iklan gagal disimpan");
    return { formId: parsedInput.formId };
  });

export const setMetaCampaignProjectAction = syncClient
  .inputSchema(metaCampaignProjectSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("set_meta_campaign_project", {
      p_campaign: parsedInput.campaignId,
      p_project: parsedInput.projectId as string,
    });
    if (error) throw syncError(error, "Proyek kampanye gagal disimpan");
    return { campaignId: parsedInput.campaignId };
  });
