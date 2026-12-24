import { formatRupiahRange } from "@/lib/format";
import type { LandingPage } from "../queries/public";

interface ProjectFacts {
  name: string;
  area: string | null;
  price: number | null;
}

export function landingPageHeadline(page: Pick<LandingPage, "blocks" | "title">): string {
  const hero = page.blocks.find((block) => block.type === "hero");
  return hero?.type === "hero" ? hero.content.headline : page.title;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 3).trimEnd()}...` : text;
}

export function describeLandingPage(
  page: Pick<LandingPage, "blocks" | "seoDescription">,
  project: ProjectFacts,
): string {
  if (page.seoDescription) return page.seoDescription;
  const hero = page.blocks.find((block) => block.type === "hero");
  const parts = [
    hero?.type === "hero" && hero.content.subheadline
      ? hero.content.subheadline
      : `${project.name}${project.area ? `, ${project.area}` : ""}.`,
  ];
  if (project.price !== null) parts.push(`Harga mulai ${formatRupiahRange(project.price)}.`);
  parts.push("Minta penawaran lewat WhatsApp.");
  return clip(parts.join(" "), 160);
}
