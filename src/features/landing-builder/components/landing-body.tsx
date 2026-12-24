import { Container } from "@/components/shared/container";
import type { ProjectDetail } from "@/features/projects";
import type { LpBlock } from "../schemas/blocks";
import { heroImageOf, LandingBlock } from "./landing-blocks";
import { LpActionBar } from "./lp-chrome";

export function LandingBody({
  pageId,
  title,
  blocks,
  project,
  today,
}: {
  pageId: string;
  title: string;
  blocks: LpBlock[];
  project: ProjectDetail;
  today: string;
}) {
  const hero = blocks.find(
    (block): block is Extract<LpBlock, { type: "hero" }> => block.type === "hero",
  );
  const hasHero = hero !== undefined;
  const heroImageSrc = hero ? (heroImageOf(hero.content, project)?.src ?? null) : null;
  const anchorBlockId = hasHero
    ? null
    : (blocks.find((block) => block.type === "form_lead")?.id ?? null);
  return (
    <>
      {hasHero ? null : (
        <section className="border-b border-primary-100 bg-primary-50 py-14 sm:py-16">
          <Container>
            <h1 className="max-w-4xl text-headline text-primary-950">{title}</h1>
          </Container>
        </section>
      )}
      {blocks.map((block) => (
        <LandingBlock
          key={block.id}
          block={block}
          ctx={{ pageId, project, today, anchorBlockId, heroImageSrc }}
        />
      ))}
      <LpActionBar
        message={`Halo, saya ingin info ${project.name}.`}
        withLeadLink={hasHero || anchorBlockId !== null}
      />
    </>
  );
}
