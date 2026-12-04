import type { Metadata } from "next";
import { ArrowRight01Icon, File01Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { Button } from "@/components/ui/button";
import { brochureFor } from "@/config/brochures";
import { listSellingProjects, requireAgentUser } from "@/features/agents/server";
import { env } from "@/env";

export const metadata: Metadata = { title: "Materi promosi" };

export default async function AgentMaterialsPage() {
  await requireAgentUser();
  const projects = await listSellingProjects();
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Materi promosi" description="Brosur dan halaman resmi untuk dibagikan." />
      {projects.length === 0 ? (
        <EmptyState
          title="Belum ada proyek yang dipasarkan"
          description="Materi muncul di sini saat proyek dibuka untuk dijual."
        />
      ) : (
        <ul aria-label="Materi per proyek" className="grid gap-3 lg:grid-cols-2">
          {projects.map((project) => {
            const brochure = brochureFor(project.slug);
            const page = new URL(`/proyek/${project.slug}`, env.NEXT_PUBLIC_SITE_URL).toString();
            return (
              <li
                key={project.id}
                aria-label={`Materi ${project.name}`}
                className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
              >
                <div>
                  <p className="text-sm font-semibold">{project.name}</p>
                  {project.city ? (
                    <p className="text-xs text-muted-foreground">{project.city}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {brochure ? (
                    <Button asChild size="sm">
                      <a href={brochure} download>
                        <Icon icon={File01Icon} size={16} />
                        Unduh brosur
                      </a>
                    </Button>
                  ) : null}
                  <Button asChild size="sm" variant="outline">
                    <a href={page} target="_blank" rel="noopener">
                      <Icon icon={Link01Icon} size={16} />
                      Halaman proyek
                      <Icon icon={ArrowRight01Icon} size={16} className="arrow-nudge" />
                    </a>
                  </Button>
                </div>
                <p className="text-xs break-all text-muted-foreground">{page}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
