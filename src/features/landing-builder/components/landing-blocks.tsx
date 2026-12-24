import Image from "next/image";
import { Container } from "@/components/shared/container";
import { Icon } from "@/components/shared/icon";
import { Reveal } from "@/components/shared/reveal";
import { Section } from "@/components/shared/section";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/config/site";
import { KprTeaser } from "@/features/kpr";
import { LeadForm } from "@/features/leads";
import {
  FaqList,
  formatAddress,
  formatNearbyDistance,
  lowestPrice,
  ProjectGallery,
  shortArea,
  UnitHighlights,
  type ProjectDetail,
} from "@/features/projects";
import { formatDateWIB, formatRupiahRange } from "@/lib/format";
import { ArrowUpRight01Icon, Call02Icon, Location01Icon } from "@hugeicons/core-free-icons";
import type { LpBlock, LpBlockContent } from "../schemas/blocks";

export const LEAD_ANCHOR = "penawaran";

interface BlockContext {
  pageId: string;
  project: ProjectDetail;
  today: string;
  anchorBlockId: string | null;
  heroImageSrc: string | null;
}

export function heroImageOf(content: LpBlockContent<"hero">, project: ProjectDetail) {
  return (
    project.gallery.find((item) => item.id === content.imageId) ??
    project.cover ??
    project.gallery[0] ??
    null
  );
}

function mapsUrl(project: ProjectDetail): string {
  const query =
    project.lat !== null && project.lng !== null
      ? `${String(project.lat)},${String(project.lng)}`
      : `${project.name}, ${formatAddress(project.address)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function WhatsappButton({
  message,
  label = "Chat WhatsApp",
  variant = "outline",
}: {
  message: string;
  label?: string;
  variant?: "highlight" | "outline";
}) {
  return (
    <Button
      asChild
      size="lg"
      variant={variant}
      className={variant === "outline" ? "border-primary-200 bg-white" : undefined}
    >
      <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">
        <Icon icon={Call02Icon} aria-hidden="true" />
        {label}
      </a>
    </Button>
  );
}

function HeroBlock({ content, ctx }: { content: LpBlockContent<"hero">; ctx: BlockContext }) {
  const { project } = ctx;
  const image = heroImageOf(content, project);
  const price = lowestPrice(project.unitTypes);
  const unit = project.unitTypes[0];
  const area = shortArea(project.address);
  return (
    <section
      aria-labelledby="lp-judul"
      className="relative isolate overflow-hidden bg-primary-950 text-white"
    >
      {image ? (
        <Image
          src={image.src}
          alt={image.alt}
          fill
          preload
          fetchPriority="high"
          sizes="100vw"
          className="-z-10 object-cover object-[50%_60%]"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-primary-950/95 via-primary-950/60 to-primary-950/20 lg:bg-linear-to-r lg:from-primary-950/90 lg:via-primary-950/55 lg:to-primary-950/10"
      />
      <Container className="grid gap-10 pt-16 pb-14 sm:pt-24 lg:min-h-[calc(100svh-var(--header-height))] lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-20">
        <div className="lg:col-span-7">
          <p className="inline-flex items-center gap-2 text-sm font-medium sm:text-[0.9375rem]">
            <Icon icon={Location01Icon} aria-hidden="true" className="size-4 text-gold-300" />
            {project.name}
            {area ? `, ${area}` : null}
          </p>
          <h1 id="lp-judul" className="hero-rise mt-5 text-display text-white">
            {content.headline}
          </h1>
          {content.subheadline ? (
            <p
              className="hero-rise mt-5 max-w-xl text-lead text-primary-50"
              style={{ ["--rise-delay" as string]: "120ms" }}
            >
              {content.subheadline}
            </p>
          ) : null}
          {price || unit ? (
            <dl
              className="hero-rise mt-8 grid max-w-xl grid-cols-2 gap-x-6 gap-y-5 border-t border-white/25 pt-6 sm:grid-cols-3"
              style={{ ["--rise-delay" as string]: "220ms" }}
            >
              {price ? (
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-sm text-primary-100">Harga</dt>
                  <dd className="mt-1 font-display text-2xl font-medium text-white">
                    Mulai {formatRupiahRange(price)}
                  </dd>
                </div>
              ) : null}
              {unit ? (
                <>
                  <div>
                    <dt className="text-sm text-primary-100">Tipe</dt>
                    <dd className="mt-1 font-display text-2xl font-medium text-white">
                      {unit.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-primary-100">Kamar tidur</dt>
                    <dd className="mt-1 font-display text-2xl font-medium text-white tabular-nums">
                      {String(unit.bedrooms)}
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>
          ) : null}
          <div className="mt-8 hidden flex-wrap gap-3 lg:flex">
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/70 bg-transparent text-white hover:border-white hover:bg-white hover:text-primary-950"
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
        </div>
        <div
          id={LEAD_ANCHOR}
          className="hero-rise scroll-mt-24 rounded-3xl bg-white p-5 text-foreground sm:p-7 lg:col-span-5"
          style={{ ["--rise-delay" as string]: "320ms" }}
        >
          <h2 className="text-serif-title text-primary-950">{content.ctaLabel}</h2>
          <p className="mt-2 mb-5 text-sm text-subtle-foreground">
            Isi nama dan nomor WhatsApp. Marketing kami mengirim harga, unit tersedia, dan simulasi
            cicilan.
          </p>
          <LeadForm
            formKind="landing_page"
            landingPageId={ctx.pageId}
            projectName={project.name}
            idPrefix="lp-hero"
            label="Form minta penawaran"
            submitLabel={content.ctaLabel}
            short
          />
        </div>
      </Container>
    </section>
  );
}
function KeunggulanBlock({ content, id }: { content: LpBlockContent<"keunggulan">; id: string }) {
  return (
    <Section id={id} title={content.title}>
      <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {content.items.map((item, index) => (
          <li key={item.title}>
            <Reveal delay={index * 60} className="h-full border-t-2 border-highlight pt-5">
              <h3 className="text-serif-title text-primary-950">{item.title}</h3>
              <p className="mt-3 text-base leading-relaxed text-subtle-foreground">{item.text}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TipeUnitBlock({
  content,
  id,
  project,
}: {
  content: LpBlockContent<"tipe_unit">;
  id: string;
  project: ProjectDetail;
}) {
  if (project.unitTypes.length === 0) return null;
  return (
    <Section id={id} tone="surface" title={content.title}>
      <div className="grid gap-6">
        {project.unitTypes.map((unitType, index) => (
          <Reveal key={unitType.id} delay={index * 80}>
            <UnitHighlights unitType={unitType} nearby={project.nearby} />
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function GaleriBlock({
  content,
  id,
  project,
  heroImageSrc,
}: {
  content: LpBlockContent<"galeri">;
  id: string;
  project: ProjectDetail;
  heroImageSrc: string | null;
}) {
  const images = project.gallery.filter((image) => image.src !== heroImageSrc);
  if (images.length === 0) return null;
  return (
    <Section id={id} title={content.title}>
      <Reveal>
        <ProjectGallery images={images} projectName={project.name} />
      </Reveal>
    </Section>
  );
}

function LokasiBlock({
  content,
  id,
  project,
}: {
  content: LpBlockContent<"lokasi">;
  id: string;
  project: ProjectDetail;
}) {
  return (
    <Section id={id} tone="surface" title={content.title}>
      <Reveal className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <p className="flex gap-3">
            <Icon
              icon={Location01Icon}
              aria-hidden="true"
              className="mt-1 size-5 shrink-0 text-primary"
            />
            <span>
              <span className="block text-title text-primary-950">{project.name}</span>
              <span className="mt-2 block text-subtle-foreground">
                {formatAddress(project.address)}
              </span>
            </span>
          </p>
          <Button asChild variant="outline" className="mt-8">
            <a href={mapsUrl(project)} target="_blank" rel="noopener noreferrer">
              Buka di Google Maps
              <Icon icon={ArrowUpRight01Icon} aria-hidden="true" />
            </a>
          </Button>
        </div>
        {project.nearby.length > 0 ? (
          <ul
            aria-label="Tempat terdekat"
            className="grid content-start border-t border-neutral-300 lg:col-span-7"
          >
            {project.nearby.map((place) => {
              const distance = formatNearbyDistance(place);
              return (
                <li
                  key={place.id}
                  className="flex items-baseline justify-between gap-6 border-b border-neutral-300 py-4"
                >
                  <span className="text-base font-medium text-primary-950">{place.name}</span>
                  {distance ? (
                    <span className="shrink-0 text-base font-semibold text-primary-950 tabular-nums">
                      {distance}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Reveal>
    </Section>
  );
}

function KprBlock({
  content,
  id,
  project,
}: {
  content: LpBlockContent<"simulasi_kpr">;
  id: string;
  project: ProjectDetail;
}) {
  const price = lowestPrice(project.unitTypes);
  if (!price) return null;
  return (
    <Section id={id} title={content.title}>
      <Reveal>
        <KprTeaser price={price} />
      </Reveal>
    </Section>
  );
}

function PromoBlock({
  content,
  id,
  today,
  project,
}: {
  content: LpBlockContent<"promo">;
  id: string;
  today: string;
  project: ProjectDetail;
}) {
  if (content.endsOn && content.endsOn < today) return null;
  return (
    <section id={id} aria-labelledby={`${id}-judul`} className="py-16 sm:py-20">
      <Container>
        <Reveal className="grid gap-8 rounded-3xl border border-primary-100 bg-primary-50 px-6 py-10 sm:px-10 sm:py-12 lg:grid-cols-12 lg:items-end lg:px-14">
          <div className="lg:col-span-8">
            <h2 id={`${id}-judul`} className="text-headline text-primary-950">
              {content.title}
            </h2>
            <p className="mt-4 max-w-2xl text-lead text-neutral-700">{content.text}</p>
            {content.endsOn ? (
              <p className="mt-5 inline-flex rounded-full bg-highlight px-3.5 py-1.5 text-sm font-bold text-highlight-foreground">
                Berlaku sampai {formatDateWIB(`${content.endsOn}T12:00:00+07:00`)}
              </p>
            ) : null}
            {content.terms ? (
              <p className="mt-5 max-w-2xl text-sm text-neutral-700">{content.terms}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
            <Button asChild size="lg">
              <a href={`#${LEAD_ANCHOR}`}>Ambil promo</a>
            </Button>
            <WhatsappButton message={`Halo, saya ingin info promo ${project.name}.`} />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

function TestimoniBlock({ content, id }: { content: LpBlockContent<"testimoni">; id: string }) {
  return (
    <Section id={id} tone="surface" title={content.title}>
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {content.items.map((item, index) => (
          <li key={`${item.name}-${String(index)}`}>
            <Reveal delay={index * 60} className="h-full">
              <figure className="flex h-full flex-col rounded-2xl border border-neutral-200 bg-card p-6">
                <blockquote className="flex-1 border-l-2 border-highlight pl-4 font-display text-lg leading-relaxed text-primary-950">
                  <p>{item.quote}</p>
                </blockquote>
                <figcaption className="mt-6 border-t border-neutral-200 pt-4 text-sm">
                  <span className="block font-semibold text-primary-950">{item.name}</span>
                  {item.detail ? (
                    <span className="text-subtle-foreground">{item.detail}</span>
                  ) : null}
                </figcaption>
              </figure>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function faqItems(
  content: LpBlockContent<"faq">,
  project: ProjectDetail,
): { id: string; question: string; answer: string }[] {
  return content.items.length > 0
    ? content.items.map((item, index) => ({ id: `faq-${String(index)}`, ...item }))
    : project.faqs;
}

function FaqBlock({
  content,
  id,
  project,
}: {
  content: LpBlockContent<"faq">;
  id: string;
  project: ProjectDetail;
}) {
  const items = faqItems(content, project);
  if (items.length === 0) return null;
  return (
    <Section id={id} title={content.title}>
      <Reveal className="max-w-3xl">
        <FaqList items={items} />
      </Reveal>
    </Section>
  );
}

function FormBlock({
  content,
  id,
  ctx,
}: {
  content: LpBlockContent<"form_lead">;
  id: string;
  ctx: BlockContext;
}) {
  return (
    <Section id={id} tone="surface" aria-labelledby={`${id}-judul`}>
      <Reveal className="grid overflow-hidden rounded-3xl border border-neutral-200 bg-card lg:grid-cols-12">
        <div className="flex flex-col gap-4 bg-primary px-5 py-10 text-primary-foreground sm:px-10 lg:col-span-5 lg:px-12 lg:py-14">
          <h2 id={`${id}-judul`} className="text-headline">
            {content.title}
          </h2>
          <p className="text-lead text-primary-50">
            {content.description ??
              "Isi nama dan nomor WhatsApp. Marketing kami menghubungi Anda di jam kerja."}
          </p>
        </div>
        <div className="px-5 py-8 sm:px-10 sm:py-10 lg:col-span-7 lg:px-12 lg:py-14">
          <LeadForm
            formKind="landing_page"
            landingPageId={ctx.pageId}
            projectName={ctx.project.name}
            idPrefix={`lp-${id}`}
            label={content.title}
          />
        </div>
      </Reveal>
    </Section>
  );
}

function CtaWaBlock({ content, id }: { content: LpBlockContent<"cta_wa">; id: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-judul`} className="py-16 sm:py-20">
      <Container>
        <Reveal className="flex flex-col items-start gap-8 rounded-3xl bg-primary px-6 py-10 text-primary-foreground sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between lg:px-14">
          <div className="max-w-2xl">
            <h2 id={`${id}-judul`} className="text-headline">
              {content.title}
            </h2>
            {content.text ? <p className="mt-4 text-lead text-primary-50">{content.text}</p> : null}
          </div>
          <div className="shrink-0">
            <WhatsappButton
              message={content.message}
              label="Hubungi marketing"
              variant="highlight"
            />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

export function LandingBlock({ block, ctx }: { block: LpBlock; ctx: BlockContext }) {
  const id = block.id === ctx.anchorBlockId ? LEAD_ANCHOR : `blok-${block.id.slice(0, 8)}`;
  switch (block.type) {
    case "hero":
      return <HeroBlock content={block.content} ctx={ctx} />;
    case "keunggulan":
      return <KeunggulanBlock content={block.content} id={id} />;
    case "tipe_unit":
      return <TipeUnitBlock content={block.content} id={id} project={ctx.project} />;
    case "galeri":
      return (
        <GaleriBlock
          content={block.content}
          id={id}
          project={ctx.project}
          heroImageSrc={ctx.heroImageSrc}
        />
      );
    case "lokasi":
      return <LokasiBlock content={block.content} id={id} project={ctx.project} />;
    case "simulasi_kpr":
      return <KprBlock content={block.content} id={id} project={ctx.project} />;
    case "promo":
      return <PromoBlock content={block.content} id={id} today={ctx.today} project={ctx.project} />;
    case "testimoni":
      return <TestimoniBlock content={block.content} id={id} />;
    case "faq":
      return <FaqBlock content={block.content} id={id} project={ctx.project} />;
    case "form_lead":
      return <FormBlock content={block.content} id={id} ctx={ctx} />;
    case "cta_wa":
      return <CtaWaBlock content={block.content} id={id} />;
  }
}
