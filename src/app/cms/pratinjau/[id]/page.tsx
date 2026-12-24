import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCmsUser } from "@/features/cms-panel";
import { getCmsLandingPreview, LandingBody, LpFooter, LpHeader } from "@/features/landing-builder";
import { getProjectBySlug } from "@/features/projects";

export const metadata: Metadata = { title: "Pratinjau landing page" };

const LIGHT_THEME = `document.documentElement.removeAttribute("data-tema")`;

export default async function CmsLandingPreviewPage({ params }: PageProps<"/cms/pratinjau/[id]">) {
  await requireCmsUser();
  const { id } = await params;
  const page = /^[0-9a-f-]{36}$/i.test(id) ? await getCmsLandingPreview(id) : null;
  if (!page) notFound();
  const project = page.projectSlug ? await getProjectBySlug(page.projectSlug) : null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

  return (
    <div className="site flex min-h-dvh flex-col bg-background text-foreground [--fab-offset:4.75rem] lg:[--fab-offset:0px]">
      <script dangerouslySetInnerHTML={{ __html: LIGHT_THEME }} />
      <div className="pointer-events-none flex flex-1 flex-col select-none">
        <LpHeader message="Halo, saya ingin info unit dan harga." />
        <main id="konten" className="flex-1">
          {project ? (
            <fieldset disabled className="contents">
              <legend className="sr-only">Pratinjau {page.title}</legend>
              <LandingBody
                pageId={page.id}
                title={page.title}
                blocks={page.blocks}
                project={project}
                today={today}
              />
            </fieldset>
          ) : (
            <section className="mx-auto grid max-w-md gap-2 px-6 py-24 text-center">
              <h1 className="text-title font-semibold">Proyek belum terbit</h1>
              <p className="text-sm text-muted-foreground">
                Terbitkan proyeknya dulu agar pratinjau bisa tampil.
              </p>
            </section>
          )}
        </main>
        <LpFooter />
      </div>
    </div>
  );
}
