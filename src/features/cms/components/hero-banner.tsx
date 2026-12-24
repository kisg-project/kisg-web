import { getImageProps } from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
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
  const common = {
    alt: banner.alt,
    fill: true,
    sizes: "(min-width: 1280px) 58vw, (min-width: 1024px) 50vw, 100vw",
  } as const;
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

function rise(delay: number) {
  return { ["--rise-delay" as string]: `${String(delay)}ms` };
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
    <div className="max-w-xl">
      {project?.area ? (
        <p
          className="hero-rise inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white px-3.5 py-1.5 text-sm font-medium text-primary-900"
          style={rise(0)}
        >
          <Icon icon={Location01Icon} aria-hidden="true" className="size-4 text-primary" />
          {project.name}, {project.area}
        </p>
      ) : null}
      <Title className="hero-rise mt-6 text-display text-primary-950" style={rise(120)}>
        {banner.title}
      </Title>
      {banner.subtitle ? (
        <p className="hero-rise mt-5 text-lead text-neutral-700" style={rise(240)}>
          {banner.subtitle}
        </p>
      ) : null}
      <div className="hero-rise mt-8 flex flex-col gap-3 sm:flex-row" style={rise(360)}>
        {banner.cta ? (
          <Button asChild size="lg">
            <Link href={banner.cta.href}>
              {banner.cta.label}
              <Icon icon={ArrowRight02Icon} aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        <Button asChild size="lg" variant="outline" className="border-primary-200 bg-white">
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
      className="hero-rise w-full rounded-2xl border border-primary-100 bg-white px-5 py-4 shadow-[0_12px_32px_-16px_var(--color-primary-900)] sm:w-auto sm:min-w-64"
      style={rise(480)}
    >
      <p className="text-sm text-neutral-600">Harga {project.name}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-primary-950">
        Mulai {formatRupiahRange(price)}
      </p>
      <p className="mt-1 text-sm text-primary-800">KPR konvensional dan syariah</p>
    </div>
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
      <section className="bg-primary-50 py-20 text-primary-950 sm:py-28">
        <Container>
          <h1 className="max-w-3xl text-display">{project?.name ?? "KIS Group"}</h1>
          {project?.area ? <p className="mt-4 text-lead text-neutral-700">{project.area}</p> : null}
        </Container>
      </section>
    );
  }
  const price = project?.lowestPrice ?? null;
  const slides: HeroSlide[] = banners.map((banner, index) => ({
    id: banner.id,
    label: banner.title,
    image: slideImage(banner),
    content: <SlideContent banner={banner} project={project} isFirst={index === 0} />,
    aside: project && price ? <PricePanel price={price} project={project} /> : undefined,
  }));
  return <HeroCarousel slides={slides} />;
}
