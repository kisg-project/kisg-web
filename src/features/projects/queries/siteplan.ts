import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/config/cache-tags";
import type { UnitStatus } from "@/config/units";
import { parseSiteplanPoints, type SiteplanImage, type SiteplanPoint } from "@/lib/siteplan";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { handleContentError } from "@/lib/supabase/query-error";

export interface SiteplanUnit {
  id: string;
  code: string;
  status: UnitStatus;
  price: number | null;
  landArea: number | null;
  buildingArea: number | null;
  typeName: string | null;
  points: SiteplanPoint[];
}

export interface ProjectSiteplan {
  image: SiteplanImage;
  units: SiteplanUnit[];
}

export async function getProjectSiteplan(projectId: string): Promise<ProjectSiteplan | null> {
  "use cache";
  cacheTag(CACHE_TAGS.siteplan);
  cacheLife("minutes");
  const supabase = createSupabasePublicClient();
  const [project, units] = await Promise.all([
    supabase
      .from("projects")
      .select("siteplan_path, siteplan_width, siteplan_height")
      .eq("id", projectId)
      .maybeSingle(),
    supabase
      .from("units")
      .select(
        "id, code, status, price, land_area, building_area, siteplan_points, unit_type:unit_types(name)",
      )
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .not("siteplan_points", "is", null)
      .order("block")
      .order("number"),
  ]);
  if (project.error) return handleContentError("siteplan", project.error, null);
  if (units.error) return handleContentError("kavling siteplan", units.error, null);
  const row = project.data;
  if (!row?.siteplan_path || !row.siteplan_width || !row.siteplan_height) return null;
  const marked = units.data.flatMap((unit) => {
    const points = parseSiteplanPoints(unit.siteplan_points);
    return points
      ? [
          {
            id: unit.id,
            code: unit.code,
            status: unit.status,
            price: unit.price,
            landArea: unit.land_area,
            buildingArea: unit.building_area,
            typeName: unit.unit_type?.name ?? null,
            points,
          },
        ]
      : [];
  });
  if (marked.length === 0) return null;
  return {
    image: {
      url: supabase.storage.from("public-assets").getPublicUrl(row.siteplan_path).data.publicUrl,
      width: row.siteplan_width,
      height: row.siteplan_height,
    },
    units: marked,
  };
}
