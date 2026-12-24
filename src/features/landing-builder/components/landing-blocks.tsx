import Image from "next/image";
import { Container } from "@/components/shared/container";
import { Icon } from "@/components/shared/icon";
import { Reveal } from "@/components/shared/reveal";
import { RoofLine } from "@/components/shared/roof-line";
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
  variant = "outline-light",
}: {
  message: string;
  label?: string;
  variant?: "outline-light" | "highlight" | "outline";
}) {
  return (
    <Button
      asChild
      size="lg"
      variant={variant === "outline-light" ? "outline" : variant}
      className={
        variant === "outline-light"
          ? "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
          : undefined
      }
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
  const image =
    project.gallery.find((item) => item.id === content.imageId) ??
    project.cover ??
    project.gallery[0];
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
          className="-z-20 object-cover"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-primary-950 via-primary-950/80 to-primary-950/40 lg:bg-linear-to-r lg:from-primary-950 lg:via-primary-950/85 lg:to-primary-950/30"
      />
      <Container className="grid gap-10 pt-12 pb-14 sm:pt-16 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-20">
        <div className="lg:col-span-7">
          <RoofLine strokeWidth={2} className="roof-trace h-7 w-24 text-highlight" />
          <p className="mt-5 flex items-center gap-2 text-sm font-medium text-primary-100">
            <Icon icon={Location01Icon} aria-hidden="true" className="size-4" />
            {project.name}
            {area ? `, ${area}` : null}
          </p>
          <h1
            id="lp-judul"
            className="hero-rise mt-4 text-[clamp(2.25rem,1.6rem+3vw,4rem)] leading-[1.05] font-bold tracking-tight text-balance"
          >
            {content.headline}
          </h1>
          {content.subheadline ? (
            <p
              className="hero-rise mt-5 max-w-xl text-lead text-primary-100"
              style={{ ["--rise-delay" as string]: "120ms" }}
            >
              {content.subheadline}
            </p>
          ) : null}
          {price || unit ? (
            <dl
              className="hero-rise mt-8 grid max-w-xl grid-cols-2 gap-px overflow-hidden rounded-sm border border-white/15 bg-white/15 sm:grid-cols-3"
              style={{ ["--rise-delay" as string]: "220ms" }}
            >
              {price ? (
                <div className="col-span-2 bg-primary-950/70 p-4 sm:col-span-1">
                  <dt className="text-xs text-primary-200">Harga</dt>
                  <dd className="mt-1 text-lg font-bold text-highlight">
                    Mulai {formatRupiahRange(price)}
                  </dd>
                </div>
              ) : null}
              {unit ? (
                <>
                  <div className="bg-primary-950/70 p-4">
                    <dt className="text-xs text-primary-200">Tipe</dt>
                    <dd className="mt-1 text-lg font-bold">{unit.name}</dd>
                  </div>
                  <div className="bg-primary-950/70 p-4">
                    <dt className="text-xs text-primary-200">Kamar tidur</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">{String(unit.bedrooms)}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          ) : null}
          <div className="mt-8 hidden flex-wrap gap-3 lg:flex">
            <WhatsappButton message={`Halo, saya ingin info ${project.name}.`} />
          </div>
        </div>
        <div
          id={LEAD_ANCHOR}
          className="hero-rise scroll-mt-24 rounded-md border-t-2 border-highlight bg-white p-5 text-foreground shadow-lg sm:p-7 lg:col-span-5"
          style={{ ["--rise-delay" as string]: "320ms" }}
        >
          <h2 className="text-title text-primary-950">{content.ctaLabel}</h2>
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
              <h3 className="text-title text-primary-950">{item.title}</h3>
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
}: {
  content: LpBlockContent<"galeri">;
  id: string;
  project: ProjectDetail;
}) {
  if (project.gallery.length === 0) return null;
  return (
    <Section id={id} title={content.title}>
      <Reveal>
        <ProjectGallery images={project.gallery} projectName={project.name} />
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
    <section
      id={id}
      aria-labelledby={`${id}-judul`}
      className="relative isolate overflow-hidden bg-primary-950 py-16 text-white sm:py-20"
    >
      <RoofLine
        strokeWidth={1.5}
        className="absolute -right-10 bottom-0 -z-10 h-40 w-[28rem] text-highlight/30 sm:h-56 sm:w-[40rem]"
      />
      <Container className="grid gap-8 lg:grid-cols-12 lg:items-end">
        <Reveal className="lg:col-span-8">
          <h2 id={`${id}-judul`} className="text-headline">
            {content.title}
          </h2>
          <p className="mt-4 max-w-2xl text-lead text-primary-100">{content.text}</p>
          {content.endsOn ? (
            <p className="mt-5 inline-flex rounded-sm border border-highlight/60 px-3 py-1.5 text-sm font-semibold text-highlight">
              Berlaku sampai {formatDateWIB(`${content.endsOn}T12:00:00+07:00`)}
            </p>
          ) : null}
          {content.terms ? (
            <p className="mt-5 max-w-2xl text-sm text-primary-200">{content.terms}</p>
          ) : null}
        </Reveal>
        <Reveal delay={80} className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
          <Button asChild size="lg" variant="highlight">
            <a href={`#${LEAD_ANCHOR}`}>Ambil promo</a>
          </Button>
          <WhatsappButton message={`Halo, saya ingin info promo ${project.name}.`} />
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
              <figure className="flex h-full flex-col rounded-md border border-neutral-200 bg-card p-6">
                <blockquote className="flex-1 text-base leading-relaxed text-primary-950">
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
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        <Reveal className="lg:col-span-5">
          <h2 id={`${id}-judul`} className="text-headline text-primary-950">
            {content.title}
          </h2>
          <p className="mt-4 text-lead text-subtle-foreground">
            {content.description ??
              "Isi nama dan nomor WhatsApp. Marketing kami menghubungi Anda di jam kerja."}
          </p>
        </Reveal>
        <Reveal
          delay={80}
          className="rounded-md border border-neutral-200 bg-card p-5 sm:p-8 lg:col-span-7"
        >
          <LeadForm
            formKind="landing_page"
            landingPageId={ctx.pageId}
            projectName={ctx.project.name}
            idPrefix={`lp-${id}`}
            label={content.title}
          />
        </Reveal>
      </div>
    </Section>
  );
}

function CtaWaBlock({ content, id }: { content: LpBlockContent<"cta_wa">; id: string }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-judul`}
      className="relative isolate overflow-hidden bg-primary-950 py-16 text-white sm:py-20"
    >
      <RoofLine
        strokeWidth={1.5}
        className="absolute -right-10 bottom-0 -z-10 h-40 w-[28rem] text-highlight/30 sm:h-56 sm:w-[40rem]"
      />
      <Container className="flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
        <Reveal>
          <h2 id={`${id}-judul`} className="max-w-2xl text-headline">
            {content.title}
          </h2>
          {content.text ? (
            <p className="mt-4 max-w-2xl text-lead text-primary-100">{content.text}</p>
          ) : null}
        </Reveal>
        <Reveal delay={80}>
          <WhatsappButton message={content.message} label="Hubungi marketing" variant="highlight" />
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
      return <GaleriBlock content={block.content} id={id} project={ctx.project} />;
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
