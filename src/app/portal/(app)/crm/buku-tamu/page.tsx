import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { CRM_MANAGER_ROLES } from "@/config/crm";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { CopyLinkButtons } from "@/features/crm";
import { getPublishedProjects } from "@/features/projects";

export const metadata: Metadata = { title: "Buku tamu show unit" };

export default async function GuestBookLinksPage() {
  await requirePortalUser([...CRM_MANAGER_ROLES, "marketing"]);
  const projects = (await getPublishedProjects()).filter(
    (project) => project.status !== "sold_out",
  );
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/crm"
        backLabel="Kembali ke CRM"
        title="Buku tamu show unit"
        description="Buka di tablet show unit. Tamu yang mengisi langsung masuk CRM sebagai walk in."
      />
      {projects.length === 0 ? (
        <EmptyState
          title="Belum ada proyek yang dipasarkan"
          description="Buku tamu tersedia untuk proyek yang sedang dijual."
        />
      ) : (
        <ul aria-label="Buku tamu per proyek" className="grid gap-3 lg:grid-cols-2">
          {projects.map((project) => {
            const url = new URL(`/buku-tamu/${project.slug}`, env.NEXT_PUBLIC_SITE_URL).toString();
            return (
              <li
                key={project.slug}
                aria-label={`Buku tamu ${project.name}`}
                className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
              >
                <p className="text-sm font-semibold">{project.name}</p>
                <p className="text-xs break-all text-muted-foreground">{url}</p>
                <CopyLinkButtons url={url} label={`buku tamu ${project.name}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
