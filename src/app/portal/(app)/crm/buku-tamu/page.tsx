import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { CRM_MANAGER_ROLES } from "@/config/crm";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import { CopyLinkButtons, QrPosterButton } from "@/features/crm";
import { getPublishedProjects } from "@/features/projects";
import { qrSvg } from "@/lib/qr/svg";

export const metadata: Metadata = { title: "Buku tamu show unit" };

export default async function GuestBookLinksPage() {
  await requirePortalUser([...CRM_MANAGER_ROLES, "marketing"]);
  const projects = (await getPublishedProjects()).filter(
    (project) => project.status !== "sold_out",
  );
  const items = await Promise.all(
    projects.map(async (project) => {
      const url = new URL(`/buku-tamu/${project.slug}`, env.NEXT_PUBLIC_SITE_URL).toString();
      return { slug: project.slug, name: project.name, url, svg: await qrSvg(url) };
    }),
  );
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Buku tamu show unit"
        description="Pasang QR di show unit atau buka di tablet. Tamu yang mengisi masuk CRM sebagai walk in."
      />
      {items.length === 0 ? (
        <EmptyState
          title="Belum ada proyek yang dipasarkan"
          description="Buku tamu tersedia untuk proyek yang sedang dijual."
        />
      ) : (
        <ul aria-label="Buku tamu per proyek" className="grid gap-3 lg:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.slug}
              aria-label={`Buku tamu ${item.name}`}
              className="flex flex-wrap items-start gap-4 rounded-xl border border-(--line-strong) bg-card p-4"
            >
              <div
                role="img"
                aria-label={`QR buku tamu ${item.name}`}
                className="size-32 shrink-0 rounded-lg border border-(--line-strong) bg-white p-1.5 text-neutral-950 [&>svg]:size-full"
                dangerouslySetInnerHTML={{ __html: item.svg }}
              />
              <div className="grid min-w-0 flex-1 basis-56 content-start gap-3">
                <p className="text-sm font-semibold">{item.name}</p>
                <p className="text-xs break-all text-muted-foreground">{item.url}</p>
                <div className="flex flex-wrap gap-2">
                  <CopyLinkButtons url={item.url} label={`buku tamu ${item.name}`} />
                  <QrPosterButton url={item.url} slug={item.slug} projectName={item.name} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
