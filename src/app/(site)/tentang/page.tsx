import type { Metadata } from "next";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { CtaPanel } from "@/components/site/cta-panel";
import { MediaCard } from "@/components/site/media-card";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { formatOfficeAddress, siteConfig, whatsappLink } from "@/config/site";
import { formatAddress, getPublishedProjects, lowestPrice } from "@/features/projects";
import { formatRupiahRange } from "@/lib/format";
import { pageMetadata } from "@/lib/seo/page-metadata";
import {
  Agreement01Icon,
  BubbleChatIcon,
  Building03Icon,
  Calendar03Icon,
  Call02Icon,
  Home01Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

const SERVICE_ICONS = [Home01Icon, Agreement01Icon, BubbleChatIcon] as const;

export const metadata: Metadata = pageMetadata({
  path: "/tentang",
  title: "Tentang kami",
  description: `${siteConfig.legalName}, developer perumahan di Bekasi. Profil, proyek, dan kontak kantor pemasaran.`,
});

export default async function AboutPage() {
  const projects = await getPublishedProjects();
  const { company } = siteConfig;
  const facts = [
    { icon: Building03Icon, label: "Badan usaha", value: siteConfig.legalName },
    { icon: Calendar03Icon, label: "Berdiri", value: String(company.foundedYear) },
    { icon: Location01Icon, label: "Kantor pemasaran", value: formatOfficeAddress() },
  ];

  return (
    <>
      <PageHero
        title="Tentang KIS Group"
        description="Developer perumahan di Kabupaten Bekasi."
        crumbs={[{ name: "Tentang", path: "/tentang" }]}
      />
      <Section title="Profil singkat">
        <Reveal className="mb-8 grid max-w-3xl gap-3 text-base leading-relaxed">
          {company.summary.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </Reveal>
        <dl className="grid gap-x-8 gap-y-6 border-y border-neutral-200 py-8 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map((fact, index) => (
            <Reveal key={fact.label} delay={index * 80} className="min-w-0">
              <dt className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                  <Icon icon={fact.icon} aria-hidden="true" className="size-5" />
                </span>
                {fact.label}
              </dt>
              <dd className="mt-2 pl-14 font-semibold text-primary-950">{fact.value}</dd>
            </Reveal>
          ))}
        </dl>
      </Section>
      <Section tone="surface" title="Visi dan misi">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <Reveal className="border-l-2 border-highlight pl-6 lg:col-span-5">
            <h3 className="text-sm font-semibold text-muted-foreground">Visi</h3>
            <p className="mt-3 text-serif-title text-primary-950">{company.vision}</p>
          </Reveal>
          <Reveal delay={80} className="lg:col-span-7">
            <h3 className="text-sm font-semibold text-muted-foreground">Misi</h3>
            <ul className="mt-3 grid">
              {company.missions.map((mission) => (
                <li
                  key={mission}
                  className="flex gap-3 border-b border-neutral-300 py-4 first:pt-0 last:border-b-0"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2.5 size-1.5 shrink-0 rounded-full bg-highlight"
                  />
                  <span>{mission}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </Section>
      <Section title="Layanan">
        <ul className="grid gap-8 sm:grid-cols-3">
          {company.services.map((service, index) => {
            const serviceIcon = SERVICE_ICONS[index] ?? Home01Icon;
            return (
              <li key={service.title}>
                <Reveal
                  delay={index * 80}
                  className="flex h-full flex-col gap-3 border-t-2 border-primary-100 pt-6"
                >
                  <Icon icon={serviceIcon} aria-hidden="true" className="size-7 text-primary" />
                  <h3 className="text-serif-title text-primary-950">{service.title}</h3>
                  <p className="text-sm text-subtle-foreground">{service.body}</p>
                </Reveal>
              </li>
            );
          })}
        </ul>
      </Section>
      {projects.length > 0 ? (
        <Section tone="surface" title="Proyek">
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project, index) => {
              const price = lowestPrice(project.unitTypes);
              return (
                <li key={project.id}>
                  <Reveal delay={index * 80} className="h-full">
                    <MediaCard
                      href={`/proyek/${project.slug}`}
                      title={project.name}
                      image={project.cover}
                      meta={price ? `Mulai ${formatRupiahRange(price)}` : undefined}
                    >
                      {formatAddress(project.address)}
                    </MediaCard>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
      <CtaPanel
        id="hubungi-kami"
        title="Hubungi kami"
        description={
          <>
            WhatsApp marketing {siteConfig.whatsapp.display}, Instagram{" "}
            <a
              href={siteConfig.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Instagram ${siteConfig.instagram.handle}`}
              className="font-semibold text-white underline underline-offset-4"
            >
              {siteConfig.instagram.handle}
            </a>
            , atau datang ke kantor pemasaran di Bekasi Utara.
          </>
        }
        action={
          <Button asChild variant="highlight" size="lg">
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">
              <Icon icon={Call02Icon} aria-hidden="true" />
              Chat WhatsApp
            </a>
          </Button>
        }
      />{" "}
    </>
  );
}
