import type { Metadata } from "next";
import { LandingRoute, landingMetadata } from "./_landing/landing-route";

export async function generateMetadata({ params }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return landingMetadata(slug);
}

export default async function LandingPageRoute({ params }: PageProps<"/lp/[slug]">) {
  const { slug } = await params;
  return <LandingRoute slug={slug} bucket={0} />;
}
