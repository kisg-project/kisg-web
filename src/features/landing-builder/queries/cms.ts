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

export interface CmsLandingPage extends CmsLandingRow {
  projectId: string;
  projectSlug: string | null;
  projectPublished: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  chatEnabled: boolean;
  blocks: CmsLandingBlock[];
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
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.content_status,
    publishAt: row.publish_at,
    projectName: row.project.name,
    updatedAt: row.updated_at,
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
    .is("variant_of", null)
    .maybeSingle();
  if (!data) return null;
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
  return { id: page.id, title: page.title, projectSlug: page.projectSlug, blocks };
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
