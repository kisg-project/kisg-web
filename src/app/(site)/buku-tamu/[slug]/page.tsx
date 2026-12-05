import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Section } from "@/components/shared/section";
import { LeadForm } from "@/features/leads";
import { getProjectBySlug } from "@/features/projects";

export async function generateMetadata({
  params,
}: PageProps<"/buku-tamu/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  return {
    title: project ? `Buku tamu ${project.name}` : "Buku tamu",
    robots: { index: false, follow: false },
  };
}

export default async function GuestBookPage({ params }: PageProps<"/buku-tamu/[slug]">) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project || project.status === "sold_out") notFound();
  return (
    <Section>
      <div className="mx-auto grid w-full max-w-xl gap-6">
        <div className="grid gap-2">
          <p className="text-sm font-semibold text-primary-700">{project.name}</p>
          <h1 className="text-3xl leading-tight font-bold tracking-tight">Buku tamu show unit</h1>
          <p className="text-subtle-foreground">
            Isi nama dan nomor WhatsApp. Marketing yang bertugas segera menemui Anda.
          </p>
        </div>
        <div className="rounded-3xl border border-primary-100 bg-card p-5 sm:p-6">
          <LeadForm
            formKind="buku_tamu"
            projectSlug={project.slug}
            projectName={project.name}
            idPrefix="buku-tamu"
          />
        </div>
      </div>
    </Section>
  );
}
