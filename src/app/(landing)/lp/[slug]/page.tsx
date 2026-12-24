import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/shared/json-ld";
import { env } from "@/env";
import { ChatLauncher } from "@/features/chat";
import {
  describeLandingPage,
  faqItems,
  getLandingPage,
  LandingBody,
  landingPageHeadline,
} from "@/features/landing-builder";
import { getProjectBySlug, lowestPrice, shortArea } from "@/features/projects";
import { shareMetadata } from "@/lib/seo/page-metadata";
import {
  faqJsonLd,
  jsonLdGraph,
  listingJsonLd,
  organizationJsonLd,
} from "@/lib/seo/structured-data";

async function load(slug: string) {
  const page = await getLandingPage(slug);
  if (!page) return null;
  const project = await getProjectBySlug(page.projectSlug);
  if (!project || project.status === "sold_out") return null;
  return { page, project };
}

export async function generateMetadata({ params }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Penawaran tidak ditemukan", robots: { index: false } };
  const { page, project } = data;
  const headline = landingPageHeadline(page);
  return shareMetadata({
    path: `/lp/${page.slug}`,
    title: page.seoTitle ?? headline,
    description: describeLandingPage(page, {
      name: project.name,
      area: shortArea(project.address),
      price: lowestPrice(project.unitTypes),
    }),
    imageAlt: headline,
  });
}

export default async function LandingPageRoute({ params }: PageProps<"/lp/[slug]">) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { page, project } = data;
  const path = `/lp/${page.slug}`;
  const firstUnit = project.unitTypes[0];
  const faqBlock = page.blocks.find((block) => block.type === "faq");
  const faqs = faqBlock?.type === "faq" ? faqItems(faqBlock.content, project) : [];
  const realtime =
    env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY
      ? { url: env.SUPABASE_URL, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }
      : null;

  return (
    <>
      <JsonLd
        data={jsonLdGraph([
          ...(firstUnit
            ? [
                listingJsonLd(env.NEXT_PUBLIC_SITE_URL, {
                  name: project.name,
                  path,
                  address: project.address,
                  imagePaths: project.gallery.slice(0, 4).map((image) => image.src),
                  unit: firstUnit,
                }),
              ]
            : []),
          ...(faqs.length > 0 ? [faqJsonLd(faqs)] : []),
          organizationJsonLd(env.NEXT_PUBLIC_SITE_URL),
        ])}
      />
      <LandingBody
        pageId={page.id}
        title={page.title}
        blocks={page.blocks}
        project={project}
        today={page.today}
      />
      {page.chatEnabled ? <ChatLauncher realtime={realtime} /> : null}
    </>
  );
}
