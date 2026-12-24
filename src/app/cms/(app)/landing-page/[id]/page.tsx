import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { requireCmsUser } from "@/features/cms-panel";
import {
  BlockList,
  DeleteLandingPageButton,
  getCmsLandingPage,
  getCmsVariantStats,
  listCmsLandingVariants,
  listCmsProjects,
  LP_STATUS_LABEL,
  LP_VARIANT_STATUS_LABEL,
  PreviewPanel,
  SettingsForm,
  VariantPanel,
  variantLabel,
  type CmsLandingPage,
  type VariantPanelItem,
} from "@/features/landing-builder";
import { toJakartaDateString } from "@/lib/format";
import { ArrowLeft01Icon, LinkSquare02Icon } from "@hugeicons/core-free-icons";

export const metadata: Metadata = { title: "Ubah landing page" };

const DAY = 24 * 60 * 60 * 1000;

function isLive(page: CmsLandingPage): boolean {
  if (page.status === "terbit") return true;
  return (
    page.status === "terjadwal" &&
    page.publishAt !== null &&
    Date.parse(page.publishAt) <= Date.now()
  );
}

async function variantItems(page: CmsLandingPage): Promise<VariantPanelItem[]> {
  const now = Date.now();
  const [variants, stats] = await Promise.all([
    listCmsLandingVariants(page.id),
    getCmsVariantStats(
      page.id,
      toJakartaDateString(new Date(now - 29 * DAY)),
      toJakartaDateString(new Date(now)),
    ),
  ]);
  const statsOf = (id: string) => ({
    visitors: stats.get(id)?.visitors ?? 0,
    leads: stats.get(id)?.leads ?? 0,
  });
  return [
    { id: page.id, key: "a", status: page.status, weight: page.weight, ...statsOf(page.id) },
    ...variants.map((variant) => ({
      id: variant.id,
      key: variant.key,
      status: variant.status,
      weight: variant.weight,
      ...statsOf(variant.id),
    })),
  ];
}

export default async function CmsLandingEditorPage({
  params,
}: PageProps<"/cms/landing-page/[id]">) {
  await requireCmsUser();
  const { id } = await params;
  const page = /^[0-9a-f-]{36}$/i.test(id) ? await getCmsLandingPage(id) : null;
  if (!page) notFound();
  const projects = await listCmsProjects();
  const images = projects.find((project) => project.id === page.projectId)?.images ?? [];
  const isVariant = page.variantOf !== null;
  const live = isVariant ? page.status === "terbit" : isLive(page);
  const items = isVariant ? [] : await variantItems(page);
  const siteUrl = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  return (
    <div className="tone-blue grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title={
          isVariant
            ? `${variantLabel(page.variantKey ?? "b")}, ${page.parentTitle ?? page.title}`
            : page.title
        }
        description={`/lp/${page.slug}`}
        actions={
          isVariant ? (
            <>
              <Badge variant={live ? "default" : "secondary"}>
                {LP_VARIANT_STATUS_LABEL[live ? "terbit" : "draft"]}
              </Badge>
              <Button asChild variant="outline">
                <Link href={`/cms/landing-page/${page.variantOf ?? ""}`}>
                  <Icon icon={ArrowLeft01Icon} aria-hidden="true" />
                  Kembali ke versi utama
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Badge variant={live ? "default" : "secondary"}>{LP_STATUS_LABEL[page.status]}</Badge>
              {live ? (
                <Button asChild variant="outline">
                  <a href={`${siteUrl}/lp/${page.slug}`} target="_blank" rel="noopener noreferrer">
                    <Icon icon={LinkSquare02Icon} aria-hidden="true" />
                    Lihat di website
                  </a>
                </Button>
              ) : null}
              <DeleteLandingPageButton id={page.id} title={page.title} />
            </>
          )
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          {isVariant ? null : (
            <>
              <section
                aria-label="Pengaturan"
                className="grid min-w-0 gap-4 app-card p-4 [contain:inline-size] sm:p-5"
              >
                <h2 className="text-base font-semibold">Pengaturan</h2>
                <SettingsForm
                  key={[
                    page.title,
                    page.slug,
                    page.projectId,
                    page.status,
                    page.publishAt,
                    page.seoTitle,
                    page.seoDescription,
                    String(page.chatEnabled),
                  ].join("|")}
                  projects={projects}
                  initial={{
                    id: page.id,
                    title: page.title,
                    slug: page.slug,
                    projectId: page.projectId,
                    status: page.status,
                    publishAt: page.publishAt ?? "",
                    seoTitle: page.seoTitle ?? "",
                    seoDescription: page.seoDescription ?? "",
                    chatEnabled: page.chatEnabled,
                  }}
                />
              </section>
              <section
                aria-label="Varian A/B"
                className="min-w-0 app-card p-4 [contain:inline-size] sm:p-5"
              >
                <VariantPanel parentId={page.id} parentLive={live} items={items} />
              </section>
            </>
          )}
          <section aria-label="Blok" className="min-w-0 app-card p-4 [contain:inline-size] sm:p-5">
            <BlockList
              pageId={page.id}
              blocks={page.blocks}
              images={images.map((image) => ({ id: image.id, alt: image.alt }))}
            />
          </section>
        </div>
        <div className="min-w-0 app-card p-4 sm:p-5 xl:sticky xl:top-20">
          <PreviewPanel src={`/cms/pratinjau/${page.id}`} version={page.updatedAt} />
        </div>
      </div>
    </div>
  );
}
