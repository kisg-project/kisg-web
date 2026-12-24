import type { Metadata } from "next";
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
  listCmsProjects,
  LP_STATUS_LABEL,
  PreviewPanel,
  SettingsForm,
} from "@/features/landing-builder";
import { LinkSquare02Icon } from "@hugeicons/core-free-icons";

export const metadata: Metadata = { title: "Ubah landing page" };

export default async function CmsLandingEditorPage({
  params,
}: PageProps<"/cms/landing-page/[id]">) {
  await requireCmsUser();
  const { id } = await params;
  const page = /^[0-9a-f-]{36}$/i.test(id) ? await getCmsLandingPage(id) : null;
  if (!page) notFound();
  const projects = await listCmsProjects();
  const images = projects.find((project) => project.id === page.projectId)?.images ?? [];
  const live = page.status === "terbit";

  return (
    <div className="tone-blue grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title={page.title}
        description={`/lp/${page.slug}`}
        actions={
          <>
            <Badge variant={live ? "default" : "secondary"}>{LP_STATUS_LABEL[page.status]}</Badge>
            {live ? (
              <Button asChild variant="outline">
                <a
                  href={`${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/lp/${page.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon icon={LinkSquare02Icon} aria-hidden="true" />
                  Lihat di website
                </a>
              </Button>
            ) : null}
            <DeleteLandingPageButton id={page.id} title={page.title} />
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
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
