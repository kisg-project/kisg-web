import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS, landingPageTag } from "@/config/cache-tags";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { handleContentError } from "@/lib/supabase/query-error";
import { parseLpBlock, type LpBlock, type LpBlockType } from "../schemas/blocks";

export interface LandingVariant {
  id: string;
  key: string;
  weight: number;
  blocks: LpBlock[];
}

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
  variants: LandingVariant[];
}

type BlockRow = { id: string; type: LpBlockType; content: unknown; sort_order: number };

function liveBlocks(rows: readonly BlockRow[]): LpBlock[] {
  return [...rows]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(parseLpBlock)
    .filter((block) => block !== null)
    .filter(
      (block, index, list) =>
        block.type !== "hero" || list.findIndex((item) => item.type === "hero") === index,
    );
}

export async function getLandingPage(slug: string): Promise<LandingPage | null> {
  "use cache";
  cacheTag(CACHE_TAGS.landingPages, landingPageTag(slug));
  cacheLife("minutes");
  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("landing_pages")
    .select(
      "id, slug, title, chat_enabled, seo_title, seo_description, updated_at, traffic_weight, project:projects!landing_pages_project_id_fkey(slug), blocks:landing_page_blocks(id, type, content, sort_order)",
    )
    .eq("slug", slug)
    .is("variant_of", null)
    .maybeSingle();
  if (error) return handleContentError("landing page", error, null);
  if (!data?.project) return null;
  const { data: variantRows, error: variantError } = await supabase
    .from("landing_pages")
    .select(
      "id, variant_key, traffic_weight, blocks:landing_page_blocks(id, type, content, sort_order)",
    )
    .eq("variant_of", data.id)
    .order("variant_key");
  if (variantError) return handleContentError("varian landing page", variantError, null);
  const blocks = liveBlocks(data.blocks);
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
    variants: [
      { id: data.id, key: "a", weight: data.traffic_weight, blocks },
      ...variantRows.map((row) => ({
        id: row.id,
        key: row.variant_key ?? "b",
        weight: row.traffic_weight,
        blocks: liveBlocks(row.blocks),
      })),
    ],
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
