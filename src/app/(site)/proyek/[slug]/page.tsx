import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/shared/container";
import { JsonLd } from "@/components/shared/json-ld";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { CtaPanel } from "@/components/site/cta-panel";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/config/site";
import { UNIT_STATUS_META } from "@/config/units";
import { env } from "@/env";
import { KprTeaser } from "@/features/kpr";
import { LeadForm } from "@/features/leads";
import {
  ConstructionUpdates,
  FaqList,
  formatAddress,
  getProjectBySlug,
  getProjectSiteplan,
  getPublishedProjects,
  lowestPrice,
  ProjectGallery,
  ProjectSiteplan,
  shortArea,
  UnitHighlights,
  type ProjectDetail,
} from "@/features/projects";
import { formatRupiah, formatRupiahRange } from "@/lib/format";
import {
  faqJsonLd,
  jsonLdGraph,
  listingJsonLd,
  organizationJsonLd,
} from "@/lib/seo/structured-data";
import { shareMetadata } from "@/lib/seo/page-metadata";
import {
  ArrowRight02Icon,
  Bathtub01Icon,
  BedDoubleIcon,
  Call02Icon,
  Home01Icon,
  Layers01Icon,
  Location01Icon,
  MapsSquare01Icon,
} from "@hugeicons/core-free-icons";
import { Icon, type AppIcon } from "@/components/shared/icon";

const STATUS_LABEL: Record<ProjectDetail["status"], string> = {
  segera: "Segera hadir",
  tersedia: "Unit tersedia",
  sold_out: "Sold out",
};

function describe(project: ProjectDetail): string {
  const unit = project.unitTypes[0];
  const parts = [`${project.name}, ${formatAddress(project.address)}.`];
  if (unit) {
    parts.push(`Rumah ${unit.name}, ${String(unit.bedrooms)} kamar tidur.`);
    if (unit.price !== null) parts.push(`Harga ${formatRupiah(unit.price)}.`);
  }
  const text = parts.join(" ");
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text;
}

export async function generateMetadata({ params }: PageProps<"/proyek/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return { title: "Proyek tidak ditemukan", robots: { index: false } };
  const description = describe(project);
  return shareMetadata({
    path: `/proyek/${project.slug}`,
    title: project.name,
    description,
    imageAlt: project.name,
  });
}

function span(values: number[], unit: string): string | null {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const suffix = unit ? ` ${unit}` : "";
  return min === max ? `${String(min)}${suffix}` : `${String(min)} sampai ${String(max)}${suffix}`;
}

function projectFacts(project: ProjectDetail): { icon: AppIcon; label: string; value: string }[] {
  const units = project.unitTypes;
  if (units.length === 0) return [];
  const facts: { icon: AppIcon; label: string; value: string | null }[] = [
    { icon: Layers01Icon, label: "Tipe unit", value: String(units.length) },
    {
      icon: Home01Icon,
      label: "Luas bangunan",
      value: span(
        units.map((unit) => unit.buildingArea),
        "m²",
      ),
    },
    {
      icon: MapsSquare01Icon,
      label: "Luas tanah",
      value: span(
        units.map((unit) => unit.landArea),
        "m²",
      ),
    },
    {
      icon: BedDoubleIcon,
      label: "Kamar tidur",
      value: span(
        units.map((unit) => unit.bedrooms),
        "",
      ),
    },
    {
      icon: Bathtub01Icon,
      label: "Kamar mandi",
      value: span(
        units.map((unit) => unit.bathrooms),
        "",
      ),
    },
  ];
  return facts.flatMap((fact) => (fact.value ? [{ ...fact, value: fact.value }] : []));
}

function mapsUrl(project: ProjectDetail): string {
  const query =
    project.lat !== null && project.lng !== null
      ? `${String(project.lat)},${String(project.lng)}`
      : `${project.name}, ${formatAddress(project.address)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default async function ProjectPage({ params }: PageProps<"/proyek/[slug]">) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();

  const path = `/proyek/${project.slug}`;
  const firstUnit = project.unitTypes[0];
  const fromPrice = lowestPrice(project.unitTypes);
  const area = shortArea(project.address);
  const soldOut = project.status === "sold_out";
  const available = soldOut
    ? (await getPublishedProjects()).find((item) => item.status !== "sold_out")
    : undefined;
  const siteplan = await getProjectSiteplan(project.id);
  const heroImage = project.cover ?? project.gallery[0] ?? null;
  const gallery = project.gallery.filter((image) => image.src !== heroImage?.src);
  const facts = projectFacts(project);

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
          ...(project.faqs.length > 0 ? [faqJsonLd(project.faqs)] : []),
          organizationJsonLd(env.NEXT_PUBLIC_SITE_URL),
        ])}
      />
      <PageHero
        title={project.name}
        image={heroImage ? { src: heroImage.src, alt: heroImage.alt } : null}
        description={
          project.tagline ??
          (area ? `Perumahan di ${area}, ${project.address.city ?? ""}`.trim() : undefined)
        }
        crumbs={[
          { name: "Proyek", path: "/proyek" },
          { name: project.name, path },
        ]}
      >
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-primary-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-primary-900">
            {STATUS_LABEL[project.status]}
          </span>
          {fromPrice ? (
            <span className="rounded-full bg-highlight px-3.5 py-1.5 text-sm font-bold text-highlight-foreground">
              Mulai {formatRupiahRange(fromPrice)}
            </span>
          ) : null}
        </div>
      </PageHero>

      {project.description || facts.length > 0 ? (
        <section
          id="tentang-proyek"
          aria-labelledby="tentang-proyek-judul"
          className="scroll-mt-(--header-height) py-16 sm:py-20 lg:py-24"
        >
          <Container>
            <Reveal className="mx-auto max-w-3xl text-center">
              <h2 id="tentang-proyek-judul" className="text-headline text-primary-950">
                Tentang proyek
              </h2>
              {project.description ? (
                <p className="mt-6 text-lead text-neutral-700">{project.description}</p>
              ) : null}
            </Reveal>
            {facts.length > 0 ? (
              <ul
                aria-label="Ringkasan unit"
                className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-x-6 gap-y-8 border-y border-neutral-200 py-8 sm:grid-cols-3 lg:grid-cols-5"
              >
                {facts.map((fact) => (
                  <li key={fact.label} className="flex flex-col items-center gap-2 text-center">
                    <Icon icon={fact.icon} aria-hidden="true" className="size-6 text-primary" />
                    <span className="font-display text-xl font-medium text-primary-950 tabular-nums">
                      {fact.value}
                    </span>
                    <span className="text-sm text-subtle-foreground">{fact.label}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Container>
        </section>
      ) : null}

      {gallery.length > 0 ? (
        <Section id="galeri" title="Galeri" className="scroll-mt-(--header-height)">
          <Reveal>
            <ProjectGallery images={gallery} projectName={project.name} />
          </Reveal>
        </Section>
      ) : null}

      {project.unitTypes.length > 0 ? (
        <Section
          id="tipe-unit"
          tone="surface"
          title="Tipe unit"
          className="scroll-mt-(--header-height)"
        >
          <div className="grid gap-6">
            {project.unitTypes.map((unitType, index) => (
              <Reveal key={unitType.id} delay={index * 80}>
                <UnitHighlights unitType={unitType} nearby={project.nearby} />
              </Reveal>
            ))}
          </div>
        </Section>
      ) : null}

      {siteplan ? (
        <Section
          id="siteplan"
          title="Siteplan"
          description="Ketuk kavling untuk melihat status dan harga unit."
          className="scroll-mt-(--header-height)"
        >
          <Reveal>
            <ProjectSiteplan
              image={siteplan.image}
              projectName={project.name}
              units={siteplan.units.map((unit) => {
                const open = unit.status === "tersedia" && !soldOut;
                return {
                  id: unit.id,
                  code: unit.code,
                  status: unit.status,
                  points: unit.points,
                  rows: [
                    ["Status", UNIT_STATUS_META[unit.status].label],
                    ["Tipe", unit.typeName ?? "-"],
                    [
                      "Luas tanah / bangunan",
                      `${String(unit.landArea ?? "-")} / ${String(unit.buildingArea ?? "-")} m2`,
                    ],
                    ["Harga", open && unit.price ? formatRupiah(unit.price) : "-"],
                  ],
                  whatsapp: open
                    ? whatsappLink(`Halo, saya ingin info unit ${unit.code} di ${project.name}.`)
                    : null,
                };
              })}
            />
          </Reveal>
        </Section>
      ) : null}

      {firstUnit?.price ? (
        <Section
          id="simulasi-kpr"
          title="Simulasi KPR"
          description="Hitung angsuran KPR konvensional atau syariah untuk unit ini."
          className="scroll-mt-(--header-height)"
        >
          <Reveal>
            <KprTeaser price={firstUnit.price} />
          </Reveal>
        </Section>
      ) : null}

      <Section id="lokasi" tone="surface" title="Lokasi" className="scroll-mt-(--header-height)">
        <Reveal className="flex flex-col gap-4 rounded-3xl border border-neutral-200 bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <p className="flex max-w-2xl gap-3 text-base">
            <Icon
              icon={Location01Icon}
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <span>
              <span className="block font-semibold">{project.name}</span>
              {formatAddress(project.address)}
            </span>
          </p>
          <Button asChild variant="outline">
            <a href={mapsUrl(project)} target="_blank" rel="noopener noreferrer">
              Buka di Google Maps
            </a>
          </Button>
        </Reveal>
      </Section>

      {project.updates.length > 0 ? (
        <Section id="progres" title="Progres pembangunan" className="scroll-mt-(--header-height)">
          <ConstructionUpdates items={project.updates} />
        </Section>
      ) : null}

      {soldOut ? null : (
        <section
          id="minta-info"
          aria-labelledby="minta-info-judul"
          className="scroll-mt-(--header-height) bg-surface py-16 text-surface-foreground sm:py-20 lg:py-24"
        >
          <Container className="grid gap-6">
            <Reveal className="grid overflow-hidden rounded-3xl border border-neutral-200 bg-card lg:grid-cols-12">
              <div className="flex flex-col gap-6 bg-primary px-5 py-10 text-primary-foreground sm:px-10 lg:col-span-5 lg:px-12 lg:py-14">
                <h2 id="minta-info-judul" className="text-headline">
                  Minta info {project.name}
                </h2>
                <p className="text-lead text-primary-50">
                  Isi nama dan nomor WhatsApp. Marketing kami menghubungi Anda di jam kerja.
                </p>
                {fromPrice ? (
                  <p className="border-l-2 border-highlight pl-4">
                    <span className="block text-sm text-primary-100">Harga mulai</span>
                    <span className="font-display text-[1.75rem] leading-tight font-medium">
                      {formatRupiahRange(fromPrice)}
                    </span>
                  </p>
                ) : null}
                <Button
                  asChild
                  variant="outline"
                  className="mt-auto self-start border-white/70 bg-transparent text-white hover:border-white hover:bg-white hover:text-primary-950"
                >
                  <a
                    href={whatsappLink(`Halo, saya ingin info ${project.name}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon icon={Call02Icon} aria-hidden="true" />
                    Chat WhatsApp
                  </a>
                </Button>
              </div>
              <div className="px-5 py-8 sm:px-10 sm:py-10 lg:col-span-7 lg:px-12 lg:py-14">
                <LeadForm
                  formKind="minat"
                  projectSlug={project.slug}
                  projectName={project.name}
                  idPrefix="minat"
                />
              </div>
            </Reveal>
            <Reveal
              delay={80}
              className="grid gap-6 rounded-3xl border border-neutral-200 bg-card px-5 py-8 sm:px-10 lg:grid-cols-12 lg:px-12"
            >
              <div className="lg:col-span-5">
                <h3 className="text-serif-title text-primary-950">Unduh brosur</h3>
                <p className="mt-2 text-sm text-subtle-foreground">
                  Isi nama dan nomor WhatsApp, brosur PDF langsung terunduh.
                </p>
              </div>
              <div className="lg:col-span-7">
                <LeadForm
                  formKind="brosur"
                  projectSlug={project.slug}
                  projectName={project.name}
                  idPrefix="brosur"
                />
              </div>
            </Reveal>
          </Container>
        </section>
      )}
      {project.faqs.length > 0 ? (
        <Section id="faq" title="Pertanyaan umum" className="scroll-mt-(--header-height)">
          <Reveal className="max-w-3xl">
            <FaqList items={project.faqs} />
          </Reveal>
        </Section>
      ) : null}

      {soldOut ? (
        <CtaPanel
          id="cta-proyek"
          title={`Semua unit ${project.name} sudah terjual`}
          description={
            available
              ? `Unit yang masih tersedia ada di ${available.name}.`
              : "Tanya proyek berikutnya lewat WhatsApp."
          }
          action={
            available ? (
              <Button asChild variant="highlight" size="lg">
                <Link href={`/proyek/${available.slug}`}>
                  Lihat {available.name}
                  <Icon icon={ArrowRight02Icon} aria-hidden="true" />
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <CtaPanel
          id="cta-proyek"
          title={`Tertarik dengan ${project.name}?`}
          description="Tanya unit tersedia, simulasi cicilan, atau jadwal survei lewat WhatsApp."
          action={
            <Button asChild variant="highlight" size="lg">
              <a
                href={whatsappLink(`Halo, saya ingin info ${project.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon icon={Call02Icon} aria-hidden="true" />
                Hubungi marketing
              </a>
            </Button>
          }
        />
      )}
    </>
  );
}
