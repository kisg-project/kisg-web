import { getImageProps } from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { RoofLine } from "@/components/shared/roof-line";
import { whatsappLink } from "@/config/site";
import { formatRupiahRange } from "@/lib/format";
import type { Banner } from "../types";
import { HeroCarousel, type HeroSlide } from "./hero-carousel";
import { ArrowRight02Icon, Call02Icon, Location01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export interface HeroProject {
  name: string;
  area: string | null;
  lowestPrice: number | null;
}

function slideImage(banner: Banner) {
  const common = { alt: banner.alt, fill: true, sizes: "100vw" } as const;
  const desktop = getImageProps({ ...common, src: banner.image }).props;
  const mobile = getImageProps({ ...common, src: banner.mobileImage ?? banner.image }).props;
  return {
    desktopSrcSet: desktop.srcSet,
    mobileSrcSet: mobile.srcSet,
    src: mobile.src,
    sizes: mobile.sizes,
    alt: banner.alt,
  };
}

function SlideContent({
  banner,
  project,
  isFirst,
}: {
  banner: Banner;
  project: HeroProject | null;
  isFirst: boolean;
}) {
  const Title = isFirst ? "h1" : "p";
  return (
    <div className="max-w-2xl">
      <RoofLine strokeWidth={2} className="roof-trace h-7 w-24 text-highlight" />
      {project?.area ? (
        <p
          className="hero-rise mt-5 flex items-center gap-2 text-sm font-medium text-primary-100 sm:text-base"
          style={{ ["--rise-delay" as string]: "100ms" }}
        >
          <Icon icon={Location01Icon} aria-hidden="true" className="size-4 text-highlight" />
          {project.name}, {project.area}
        </p>
      ) : null}
      <Title
        className="hero-rise mt-4 text-display text-white"
        style={{ ["--rise-delay" as string]: "200ms" }}
      >
        {banner.title}
      </Title>
      {banner.subtitle ? (
        <p
          className="hero-rise mt-5 max-w-xl text-lead text-primary-100"
          style={{ ["--rise-delay" as string]: "320ms" }}
        >
          {banner.subtitle}
        </p>
      ) : null}
      <div
        className="hero-rise mt-9 flex flex-col gap-3 sm:flex-row"
        style={{ ["--rise-delay" as string]: "440ms" }}
      >
        {banner.cta ? (
          <Button asChild size="lg" variant="highlight">
            <Link href={banner.cta.href}>
              {banner.cta.label}
              <Icon icon={ArrowRight02Icon} aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        <Button
          asChild
          size="lg"
          variant="outline"
          className="border-white/50 bg-transparent text-white hover:border-white hover:bg-white/10 dark:hover:bg-white/10"
        >
          <a
            href={whatsappLink(
              project
                ? `Halo, saya ingin info ${project.name}.`
                : "Halo, saya ingin info rumah KIS Group.",
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon icon={Call02Icon} aria-hidden="true" />
            Hubungi marketing
          </a>
        </Button>
      </div>
    </div>
  );
}

function PricePanel({ price, project }: { price: number; project: HeroProject }) {
  return (
    <div
      className="hero-rise hidden w-72 border-t-2 border-highlight bg-white/95 px-6 py-5 text-primary-950 shadow-lg backdrop-blur-sm sm:block"
      style={{ ["--rise-delay" as string]: "560ms" }}
    >
      <p className="text-sm text-subtle-foreground">Harga {project.name}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">Mulai {formatRupiahRange(price)}</p>
      <p className="mt-3 text-sm text-subtle-foreground">Bisa KPR konvensional dan syariah.</p>
    </div>
  );
}

function PriceLine({ price }: { price: number }) {
  return (
    <p className="mt-6 text-lg font-semibold text-white sm:hidden">
      Mulai {formatRupiahRange(price)}
    </p>
  );
}

export function HeroBanner({
  banners,
  project,
}: {
  banners: Banner[];
  project: HeroProject | null;
}) {
  if (banners.length === 0) {
    return (
      <section className="bg-primary-950 py-20 text-white sm:py-28">
        <Container>
          <RoofLine strokeWidth={2} className="h-7 w-24 text-highlight" />
          <h1 className="mt-5 max-w-3xl text-display">{project?.name ?? "KIS Group"}</h1>
          {project?.area ? <p className="mt-4 text-lead text-primary-100">{project.area}</p> : null}
        </Container>
      </section>
    );
  }
  const price = project?.lowestPrice ?? null;
  const slides: HeroSlide[] = banners.map((banner, index) => ({
    id: banner.id,
    label: banner.title,
    image: slideImage(banner),
    content: (
      <>
        <SlideContent banner={banner} project={project} isFirst={index === 0} />
        {price ? <PriceLine price={price} /> : null}
      </>
    ),
    aside: project && price ? <PricePanel price={price} project={project} /> : undefined,
  }));
  return <HeroCarousel slides={slides} />;
}
