import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseLpBlock, type LpBlock, type LpBlockType } from "../schemas/blocks";
import type { LpStatus } from "../schemas/builder";

export interface CmsLandingRow {
  id: string;
  title: string;
  slug: string;
  status: LpStatus;
  publishAt: string | null;
  projectName: string;
  updatedAt: string;
  variants: number;
}

export interface CmsLandingBlock {
  id: string;
  type: LpBlockType;
  sortOrder: number;
  isVisible: boolean;
  content: Record<string, unknown>;
}

export interface CmsProjectOption {
  id: string;
  name: string;
  soldOut: boolean;
  images: { id: string; src: string; alt: string }[];
}

export interface CmsLandingPage extends Omit<CmsLandingRow, "variants"> {
  projectId: string;
  projectSlug: string | null;
  projectPublished: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  chatEnabled: boolean;
  variantOf: string | null;
  variantKey: string | null;
  weight: number;
  parentTitle: string | null;
  blocks: CmsLandingBlock[];
}

export interface CmsLandingVariant {
  id: string;
  key: string;
  title: string;
  status: LpStatus;
  weight: number;
}

export interface CmsVariantStats {
  visitors: number;
  visits: number;
  leads: number;
  closings: number;
}

function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function listCmsLandingPages(): Promise<CmsLandingRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("landing_pages")
    .select(
      "id, title, slug, content_status, publish_at, updated_at, project:projects!landing_pages_project_id_fkey(name)",
    )
    .is("deleted_at", null)
    .is("variant_of", null)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat landing page: ${error.message}`);
  const { data: variantRows } = await supabase
    .from("landing_pages")
    .select("variant_of")
    .is("deleted_at", null)
    .not("variant_of", "is", null);
  const counts = new Map<string, number>();
  for (const row of variantRows ?? []) {
    if (row.variant_of) counts.set(row.variant_of, (counts.get(row.variant_of) ?? 0) + 1);
  }
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.content_status,
    publishAt: row.publish_at,
    projectName: row.project.name,
    updatedAt: row.updated_at,
    variants: counts.get(row.id) ?? 0,
  }));
}

export async function getCmsLandingPage(id: string): Promise<CmsLandingPage | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("landing_pages")
    .select(
      "*, project:projects!landing_pages_project_id_fkey(name, slug, content_status), blocks:landing_page_blocks(id, type, sort_order, is_visible, content)",
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;
  const parent = data.variant_of
    ? (
        await supabase
          .from("landing_pages")
          .select("title")
          .eq("id", data.variant_of)
          .is("deleted_at", null)
          .maybeSingle()
      ).data
    : null;
  if (data.variant_of && !parent) return null;
  return {
    id: data.id,
    title: data.title,
    slug: data.slug,
    status: data.content_status,
    publishAt: data.publish_at,
    projectName: data.project.name,
    updatedAt: data.updated_at,
    projectId: data.project_id,
    projectSlug: data.project.slug,
    projectPublished: data.project.content_status === "terbit",
    seoTitle: data.seo_title,
    seoDescription: data.seo_description,
    chatEnabled: data.chat_enabled,
    variantOf: data.variant_of,
    variantKey: data.variant_key,
    weight: data.traffic_weight,
    parentTitle: parent?.title ?? null,
    blocks: [...data.blocks]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((block) => ({
        id: block.id,
        type: block.type,
        sortOrder: block.sort_order,
        isVisible: block.is_visible,
        content: objectOf(block.content),
      })),
  };
}

export interface CmsLandingPreview {
  id: string;
  title: string;
  projectSlug: string | null;
  blocks: LpBlock[];
}

export async function getCmsLandingPreview(id: string): Promise<CmsLandingPreview | null> {
  const page = await getCmsLandingPage(id);
  if (!page) return null;
  const blocks = page.blocks
    .filter((block) => block.isVisible)
    .map(parseLpBlock)
    .filter((block) => block !== null)
    .filter(
      (block, index, list) =>
        block.type !== "hero" || list.findIndex((item) => item.type === "hero") === index,
    );
  return {
    id: page.id,
    title: page.parentTitle ?? page.title,
    projectSlug: page.projectSlug,
    blocks,
  };
}

export async function listCmsLandingVariants(parentId: string): Promise<CmsLandingVariant[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("landing_pages")
    .select("id, variant_key, title, content_status, traffic_weight")
    .eq("variant_of", parentId)
    .is("deleted_at", null)
    .order("variant_key");
  if (error) throw new Error(`Gagal memuat varian: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    key: row.variant_key ?? "b",
    title: row.title,
    status: row.content_status,
    weight: row.traffic_weight,
  }));
}

export async function getCmsVariantStats(
  parentId: string,
  from: string,
  to: string,
): Promise<Map<string, CmsVariantStats>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("landing_page_report", { p_from: from, p_to: to });
  if (error) throw new Error(`Gagal memuat statistik varian: ${error.message}`);
  return new Map(
    data
      .filter((row) => row.landing_page_id === parentId)
      .map((row) => [
        row.variant_id,
        { visitors: row.visitors, visits: row.visits, leads: row.leads, closings: row.closings },
      ]),
  );
}

export async function listCmsProjects(): Promise<CmsProjectOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      "id, name, status, media:project_media(id, path, alt, kind, sort_order, width, height, deleted_at)",
    )
    .is("deleted_at", null)
    .order("sort_order");
  if (error) throw new Error(`Gagal memuat proyek: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    soldOut: row.status === "sold_out",
    images: row.media
      .filter(
        (item) => item.kind === "foto" && item.deleted_at === null && item.width && item.height,
      )
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => ({ id: item.id, src: item.path, alt: item.alt })),
  }));
}
