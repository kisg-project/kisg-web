"use server";

import { updateTag } from "next/cache";
import { CACHE_TAGS, landingPageTag } from "@/config/cache-tags";
import { ActionError, cmsActionClient } from "@/lib/safe-action";
import type { Json } from "@/lib/supabase/database.types";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { LP_BLOCK_SCHEMAS } from "../schemas/blocks";
import {
  blockVisibilitySchema,
  createLandingPageSchema,
  createVariantSchema,
  defaultBlocks,
  idSchema,
  landingSettingsSchema,
  reorderBlocksSchema,
  saveBlockSchema,
  variantSettingsSchema,
} from "../schemas/builder";

const UNIQUE_VIOLATION = "23505";

function refresh(slugs: (string | null | undefined)[]) {
  updateTag(CACHE_TAGS.landingPages);
  for (const slug of new Set(slugs)) if (slug) updateTag(landingPageTag(slug));
}

function saveError(error: { code?: string; message: string }): Error {
  return error.code === UNIQUE_VIOLATION
    ? new ActionError("Slug sudah dipakai landing page lain. Ganti slug lalu simpan lagi.")
    : new Error(`Gagal menyimpan landing page: ${error.message}`);
}

export const createLandingPageAction = cmsActionClient
  .inputSchema(createLandingPageSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data: project } = await ctx.supabase
      .from("projects")
      .select("id, name, status")
      .eq("id", input.projectId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!project) throw new ActionError("Proyek tidak ditemukan. Muat ulang halaman.");
    if (project.status === "sold_out") {
      throw new ActionError("Proyek ini sudah sold out. Pilih proyek yang masih tersedia.");
    }
    const { data: page, error } = await ctx.supabase
      .from("landing_pages")
      .insert({
        title: input.title,
        slug: input.slug,
        project_id: project.id,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) throw saveError(error);
    const { error: blockError } = await ctx.supabase.from("landing_page_blocks").insert(
      defaultBlocks(project.name).map((block, index) => ({
        landing_page_id: page.id,
        type: block.type,
        sort_order: index,
        content: block.content as NonNullable<Json>,
      })),
    );
    if (blockError) throw new Error(`Gagal membuat blok bawaan: ${blockError.message}`);
    refresh([]);
    return { id: page.id };
  });

export const saveLandingSettingsAction = cmsActionClient
  .inputSchema(landingSettingsSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data: before } = await ctx.supabase
      .from("landing_pages")
      .select("slug")
      .eq("id", input.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!before) throw new ActionError("Landing page tidak ditemukan. Muat ulang halaman.");
    const { data: project } = await ctx.supabase
      .from("projects")
      .select("status")
      .eq("id", input.projectId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!project) throw new ActionError("Proyek tidak ditemukan. Muat ulang halaman.");
    if (project.status === "sold_out" && input.status !== "draft" && input.status !== "arsip") {
      throw new ActionError("Proyek ini sudah sold out. Simpan sebagai draf atau arsip.");
    }
    const { error } = await ctx.supabase
      .from("landing_pages")
      .update({
        title: input.title,
        slug: input.slug,
        project_id: input.projectId,
        content_status: input.status,
        publish_at: input.status === "terjadwal" ? new Date(input.publishAt).toISOString() : null,
        seo_title: input.seoTitle || null,
        seo_description: input.seoDescription || null,
        chat_enabled: input.chatEnabled,
      })
      .eq("id", input.id);
    if (error) throw saveError(error);
    refresh([before.slug, input.slug]);
    return { ok: true as const };
  });

async function pageSlug(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  pageId: string,
): Promise<string> {
  const { data } = await supabase
    .from("landing_pages")
    .select("slug")
    .eq("id", pageId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) throw new ActionError("Landing page tidak ditemukan. Muat ulang halaman.");
  return data.slug;
}

export const saveLandingBlockAction = cmsActionClient
  .inputSchema(saveBlockSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const parsed = LP_BLOCK_SCHEMAS[input.type].safeParse(input.content);
    if (!parsed.success) {
      throw new ActionError(parsed.error.issues[0]?.message ?? "Isi blok belum lengkap.");
    }
    const slug = await pageSlug(ctx.supabase, input.pageId);
    const content = parsed.data as NonNullable<Json>;
    if (input.id) {
      const { data, error } = await ctx.supabase
        .from("landing_page_blocks")
        .update({ content })
        .eq("id", input.id)
        .eq("landing_page_id", input.pageId)
        .eq("type", input.type)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(`Gagal menyimpan blok: ${error.message}`);
      if (!data) throw new ActionError("Blok tidak ditemukan. Muat ulang halaman.");
      refresh([slug]);
      return { id: data.id };
    }
    const { data: last } = await ctx.supabase
      .from("landing_page_blocks")
      .select("sort_order")
      .eq("landing_page_id", input.pageId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await ctx.supabase
      .from("landing_page_blocks")
      .insert({
        landing_page_id: input.pageId,
        type: input.type,
        content,
        sort_order: input.type === "hero" ? -1 : (last?.sort_order ?? -1) + 1,
      })
      .select("id")
      .single();
    if (error?.code === UNIQUE_VIOLATION) {
      throw new ActionError("Landing page hanya boleh punya satu hero. Ubah hero yang sudah ada.");
    }
    if (error) throw new Error(`Gagal menambah blok: ${error.message}`);
    refresh([slug]);
    return { id: data.id };
  });

export const reorderLandingBlocksAction = cmsActionClient
  .inputSchema(reorderBlocksSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const slug = await pageSlug(ctx.supabase, input.pageId);
    const { error } = await ctx.supabase.rpc("reorder_landing_blocks", {
      p_page: input.pageId,
      p_ids: input.ids,
    });
    if (error?.code === "22023") throw new ActionError(error.message);
    if (error) throw new Error(`Gagal mengubah urutan blok: ${error.message}`);
    refresh([slug]);
    return { ok: true as const };
  });

export const setLandingBlockVisibilityAction = cmsActionClient
  .inputSchema(blockVisibilitySchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("landing_page_blocks")
      .update({ is_visible: input.visible })
      .eq("id", input.id)
      .select("landing_page_id")
      .maybeSingle();
    if (error) throw new Error(`Gagal mengubah blok: ${error.message}`);
    if (!data) throw new ActionError("Blok tidak ditemukan. Muat ulang halaman.");
    refresh([await pageSlug(ctx.supabase, data.landing_page_id)]);
    return { ok: true as const };
  });

export const deleteLandingBlockAction = cmsActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("landing_page_blocks")
      .delete()
      .eq("id", input.id)
      .select("landing_page_id")
      .maybeSingle();
    if (error) throw new Error(`Gagal menghapus blok: ${error.message}`);
    if (!data) throw new ActionError("Blok tidak ditemukan. Muat ulang halaman.");
    refresh([await pageSlug(ctx.supabase, data.landing_page_id)]);
    return { ok: true as const };
  });

export const deleteLandingPageAction = cmsActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("landing_pages")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", input.id)
      .is("deleted_at", null)
      .select("slug")
      .maybeSingle();
    if (error) throw new Error(`Gagal menghapus landing page: ${error.message}`);
    if (!data) throw new ActionError("Landing page tidak ditemukan. Muat ulang halaman.");
    refresh([data.slug]);
    return { ok: true as const };
  });

function rpcError(error: { code?: string; message: string }, what: string): Error {
  return error.code === "22023" || error.code === "42501"
    ? new ActionError(error.message)
    : new Error(`Gagal ${what}: ${error.message}`);
}

export const createLandingVariantAction = cmsActionClient
  .inputSchema(createVariantSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const slug = await pageSlug(ctx.supabase, input.parentId);
    const { data, error } = await ctx.supabase.rpc("create_landing_variant", {
      p_parent: input.parentId,
      ...(input.sourceId ? { p_source: input.sourceId } : {}),
    });
    if (error) throw rpcError(error, "membuat varian");
    refresh([slug]);
    return { id: data };
  });

export const saveVariantSettingsAction = cmsActionClient
  .inputSchema(variantSettingsSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const { data: row } = await ctx.supabase
      .from("landing_pages")
      .select("slug, variant_of")
      .eq("id", input.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!row) throw new ActionError("Landing page tidak ditemukan. Muat ulang halaman.");
    const { error } = await ctx.supabase
      .from("landing_pages")
      .update(
        row.variant_of && input.status
          ? { traffic_weight: input.weight, content_status: input.status }
          : { traffic_weight: input.weight },
      )
      .eq("id", input.id);
    if (error) throw new Error(`Gagal menyimpan varian: ${error.message}`);
    refresh([row.slug]);
    return { ok: true as const };
  });

export const promoteLandingVariantAction = cmsActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput: input, ctx }) => {
    const slug = await pageSlug(ctx.supabase, input.id);
    const { error } = await ctx.supabase.rpc("promote_landing_variant", { p_variant: input.id });
    if (error) throw rpcError(error, "memakai varian");
    refresh([slug]);
    return { ok: true as const };
  });
