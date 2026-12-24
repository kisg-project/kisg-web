import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS, landingPageTag } from "@/config/cache-tags";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { handleContentError } from "@/lib/supabase/query-error";
import { parseLpBlock, type LpBlock } from "../schemas/blocks";

export interface LandingPage {
  id: string;
  slug: string;
  title: string;
  projectSlug: string;
  chatEnabled: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: string;
  today: string;
  blocks: LpBlock[];
}

export async function getLandingPage(slug: string): Promise<LandingPage | null> {
  "use cache";
  cacheTag(CACHE_TAGS.landingPages, landingPageTag(slug));
  cacheLife("minutes");
  const { data, error } = await createSupabasePublicClient()
    .from("landing_pages")
    .select(
      "id, slug, title, chat_enabled, seo_title, seo_description, updated_at, project:projects!landing_pages_project_id_fkey(slug), blocks:landing_page_blocks(id, type, content, sort_order)",
    )
    .eq("slug", slug)
    .is("variant_of", null)
    .maybeSingle();
  if (error) return handleContentError("landing page", error, null);
  if (!data?.project) return null;
  const blocks = [...data.blocks]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(parseLpBlock)
    .filter((block) => block !== null)
    .filter(
      (block, index, list) =>
        block.type !== "hero" || list.findIndex((item) => item.type === "hero") === index,
    );
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    projectSlug: data.project.slug,
    chatEnabled: data.chat_enabled,
    seoTitle: data.seo_title,
    seoDescription: data.seo_description,
    updatedAt: data.updated_at,
    today: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }),
    blocks,
  };
}

export async function getLiveLandingPages(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheTag(CACHE_TAGS.landingPages);
  cacheLife("minutes");
  const { data, error } = await createSupabasePublicClient()
    .from("landing_pages")
    .select("slug, updated_at")
    .is("variant_of", null)
    .order("updated_at", { ascending: false });
  if (error) return handleContentError("landing page", error, []);
  return data.map((row) => ({ slug: row.slug, updatedAt: row.updated_at }));
}
