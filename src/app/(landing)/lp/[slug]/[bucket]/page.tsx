import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseAbBucket } from "@/lib/ab-test";
import { LandingRoute, landingMetadata } from "../_landing/landing-route";

export async function generateMetadata({
  params,
}: PageProps<"/lp/[slug]/[bucket]">): Promise<Metadata> {
  const { slug, bucket } = await params;
  if (parseAbBucket(bucket) === null) return { robots: { index: false } };
  return landingMetadata(slug);
}

export default async function LandingVariantRoute({ params }: PageProps<"/lp/[slug]/[bucket]">) {
  const { slug, bucket } = await params;
  const parsed = parseAbBucket(bucket);
  if (parsed === null) notFound();
  return <LandingRoute slug={slug} bucket={parsed} />;
}
