import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { JsonLd } from "@/components/shared/json-ld";
import { Reveal } from "@/components/shared/reveal";
import { RoofLine } from "@/components/shared/roof-line";
import { Section } from "@/components/shared/section";
import { EmptyState } from "@/components/shared/state-message";
import { MediaCard } from "@/components/site/media-card";
import { Button } from "@/components/ui/button";
import { siteConfig, whatsappLink } from "@/config/site";
import { env } from "@/env";
import {
  getActiveBanners,
  getActivePromos,
  getHomeStats,
  getPublishedPosts,
  HeroBanner,
  StatsStrip,
} from "@/features/cms";
import { KprTeaser } from "@/features/kpr";
import {
  formatAddress,
  getFeaturedProject,
  getPublishedProjects,
  lowestPrice,
  shortArea,
  UnitHighlights,
  type ProjectDetail,
} from "@/features/projects";
import { formatDateWIB, formatRupiah, formatRupiahRange } from "@/lib/format";
import { pageMetadata } from "@/lib/seo/page-metadata";
import {
  jsonLdGraph,
  listingJsonLd,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo/structured-data";
import {
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  Call02Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

function describe(project: ProjectDetail | null): string {
  if (!project) return `${siteConfig.legalName}, developer perumahan di Kabupaten Bekasi.`;
  const unit = project.unitTypes[0];
  const area = shortArea(project.address);
  const parts = [
    `${project.name}${area ? ` di ${area}` : ""}${project.address.city ? `, ${project.address.city}` : ""}.`,
  ];
  if (unit) {
    parts.push(
      `Rumah ${unit.name}, ${String(unit.bedrooms)} kamar tidur, ${String(unit.bathrooms)} kamar mandi.`,
    );
    if (unit.price !== null) parts.push(`Harga ${formatRupiah(unit.price)}.`);
  }
  return parts.join(" ").slice(0, 160);
}

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/", description: describe(await getFeaturedProject()) });
}

function mapsUrl(project: ProjectDetail): string {
  const query =
    project.lat !== null && project.lng !== null
      ? `${String(project.lat)},${String(project.lng)}`
      : `${project.name}, ${formatAddress(project.address)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default async function HomePage() {
  const [banners, project, promos, posts, stats, projects] = await Promise.all([
    getActiveBanners(),
    getFeaturedProject(),
    getActivePromos(),
    getPublishedPosts(3),
    getHomeStats(),
    getPublishedProjects(),
  ]);
  const delivered = projects.filter((item) => item.status === "sold_out");
  const firstUnit = project?.unitTypes[0];
  const projectPath = project ? `/proyek/${project.slug}` : "/";

  const bannerImages = new Set(banners.flatMap((banner) => [banner.image, banner.mobileImage]));
  const homeGallery = (project?.gallery ?? [])
    .filter((image) => !bannerImages.has(image.src))
    .slice(0, 4);

  return (
    <>
      <JsonLd
        data={jsonLdGraph([
          organizationJsonLd(env.NEXT_PUBLIC_SITE_URL),
          websiteJsonLd(env.NEXT_PUBLIC_SITE_URL),
          ...(project && firstUnit
            ? [
                listingJsonLd(env.NEXT_PUBLIC_SITE_URL, {
                  name: project.name,
                  path: projectPath,
                  address: project.address,
                  imagePaths: project.gallery.slice(0, 4).map((image) => image.src),
                  unit: firstUnit,
                }),
              ]
            : []),
        ])}
      />
      <HeroBanner
        banners={banners}
        project={
          project
            ? {
                name: project.name,
                area: shortArea(project.address),
                lowestPrice: lowestPrice(project.unitTypes),
              }
            : null
        }
      />
      <StatsStrip stats={stats} />

      {project ? (
        <>
          <Section
            id="sorotan"
            title="Proyek unggulan"
            description="Rumah yang sedang dipasarkan, lengkap dengan harga dan spesifikasi."
            className="scroll-mt-(--header-height)"
          >
            <div className="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-16">
              <Reveal className="lg:sticky lg:top-[calc(var(--header-height)+2rem)] lg:col-span-5">
                <h3 className="text-headline text-primary-950">{project.name}</h3>
                <p className="mt-5 flex gap-2 text-lead text-subtle-foreground">
                  <Icon
                    icon={Location01Icon}
                    aria-hidden="true"
                    className="mt-1 size-5 shrink-0 text-primary"
                  />
                  {formatAddress(project.address)}
                </p>
                {lowestPrice(project.unitTypes) ? (
                  <dl className="mt-8 border-y border-neutral-200 py-5">
                    <dt className="text-sm text-muted-foreground">Harga mulai</dt>
                    <dd className="mt-1 text-3xl font-bold tracking-tight text-primary-950">
                      {formatRupiahRange(lowestPrice(project.unitTypes) ?? 0)}
                    </dd>
                  </dl>
                ) : null}
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Button asChild size="lg">
                    <Link href={projectPath}>
                      Lihat detail proyek
                      <Icon icon={ArrowRight02Icon} aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline">
                    <Link href="/simulasi-kpr">Hitung cicilan</Link>
                  </Button>
                </div>
              </Reveal>
              {homeGallery.length > 0 ? (
                <ul
                  className="grid grid-cols-3 gap-2 sm:gap-3 lg:col-span-7"
                  aria-label={`Foto ${project.name}`}
                >
                  {homeGallery.map((image, index) => (
                    <li key={image.id} className={index === 0 ? "col-span-3" : undefined}>
                      <Reveal delay={index * 80}>
                        <Link
                          href={`${projectPath}#galeri`}
                          className={`group relative block overflow-hidden rounded-sm bg-primary-100 ${index === 0 ? "aspect-[16/10]" : "aspect-square"}`}
                        >
                          <Image
                            src={image.src}
                            alt={image.alt}
                            fill
                            sizes={
                              index === 0
                                ? "(min-width: 1024px) 56vw, 100vw"
                                : "(min-width: 1024px) 19vw, 33vw"
                            }
                            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                          />
                        </Link>
                      </Reveal>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Section>

          <Section id="tipe-unit" tone="surface" className="scroll-mt-(--header-height)">
            <div className="grid gap-6">
              {project.unitTypes.map((unitType, index) => (
                <Reveal key={unitType.id} delay={index * 80}>
                  <UnitHighlights unitType={unitType} nearby={project.nearby} />
                </Reveal>
              ))}
            </div>
          </Section>

          {firstUnit?.price ? (
            <Section
              id="simulasi-kpr"
              title="Simulasi KPR"
              description="KPR konvensional dan KPR syariah dari bank rekanan. Hitung angsuran, rincian biaya, dan jadwal, lalu unduh PDF."
              className="scroll-mt-(--header-height)"
            >
              <Reveal>
                <KprTeaser price={firstUnit.price} />
              </Reveal>
            </Section>
          ) : null}

          <Section
            id="lokasi"
            title="Lokasi"
            description="Alamat proyek dan tempat penting di sekitarnya."
            tone="surface"
            className="scroll-mt-(--header-height)"
          >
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
                  {project.nearby.map((place) => (
                    <li
                      key={place.id}
                      className="flex items-baseline justify-between gap-6 border-b border-neutral-300 py-4"
                    >
                      <span className="text-base font-medium text-primary-950">{place.name}</span>
                      {place.travelMinutes !== null ? (
                        <span className="shrink-0 text-sm text-subtle-foreground tabular-nums">
                          <span className="text-xl font-bold text-primary-950">
                            {String(place.travelMinutes)}
                          </span>{" "}
                          menit
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Reveal>
          </Section>
        </>
      ) : (
        <Section id="proyek" title="Proyek">
          <EmptyState
            title="Informasi proyek sedang disiapkan."
            description="Hubungi marketing lewat WhatsApp untuk info terbaru."
          />
        </Section>
      )}

      {delivered.length > 0 ? (
        <Section
          id="rekam-jejak"
          title="Rekam jejak"
          description="Proyek KIS Group yang seluruh unitnya sudah terjual."
          action={
            <Button asChild variant="outline">
              <Link href="/proyek">
                Semua proyek
                <Icon icon={ArrowRight02Icon} aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          <ul
            aria-label="Proyek terjual habis"
            className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3"
          >
            {delivered.slice(0, 3).map((item, index) => (
              <li key={item.id}>
                <Reveal delay={index * 80} className="h-full">
                  <MediaCard
                    href={`/proyek/${item.slug}`}
                    title={item.name}
                    image={item.cover}
                    badge="Sold out"
                    meta="Terjual habis"
                  >
                    {formatAddress(item.address)}
                  </MediaCard>
                </Reveal>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {promos.length > 0 ? (
        <Section id="promo" tone="surface" title="Promo berlaku">
          <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {promos.slice(0, 3).map((promo, index) => (
              <li key={promo.id}>
                <Reveal delay={index * 80} className="h-full">
                  <MediaCard
                    href={`/promo/${promo.slug}`}
                    title={promo.title}
                    image={promo.cover}
                    meta={
                      promo.endsAt ? `Berlaku sampai ${formatDateWIB(promo.endsAt)}` : undefined
                    }
                  >
                    {promo.summary}
                  </MediaCard>
                </Reveal>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {posts.length > 0 ? (
        <Section
          id="berita"
          title="Berita terbaru"
          description="Kabar KPR, kebijakan perumahan, dan panduan membeli rumah."
          action={
            <Button asChild variant="outline" className="border-primary-200">
              <Link href="/berita">
                Semua berita
                <Icon icon={ArrowRight02Icon} aria-hidden="true" />
              </Link>
            </Button>
          }
        >
          <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post, index) => (
              <li key={post.id}>
                <Reveal delay={index * 80} className="h-full">
                  <MediaCard
                    href={`/berita/${post.slug}`}
                    title={post.title}
                    image={post.cover}
                    meta={
                      <time dateTime={post.publishedAt}>{formatDateWIB(post.publishedAt)}</time>
                    }
                  >
                    {post.excerpt}
                  </MediaCard>
                </Reveal>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <section
        aria-labelledby="cta-judul"
        className="relative isolate overflow-hidden bg-primary-950 text-white"
      >
        <RoofLine
          strokeWidth={1.5}
          className="absolute -right-10 bottom-0 -z-10 h-48 w-[32rem] text-highlight/40 sm:h-64 sm:w-[44rem]"
        />
        <Reveal className="mx-auto flex w-full max-w-7xl flex-col items-start gap-8 px-4 py-20 sm:px-6 sm:py-24 md:flex-row md:items-end md:justify-between lg:px-8 lg:py-28">
          <div className="max-w-2xl">
            <h2 id="cta-judul" className="text-headline">
              Jadwalkan survei lokasi
            </h2>
            <p className="mt-5 text-lead text-primary-100">
              Lihat rumah contoh dan lingkungannya langsung. Marketing kami mengatur jadwal
              kunjungan
              {project ? ` ke ${project.name}` : ""}.
            </p>
          </div>
          <Button asChild variant="highlight" size="lg" className="shrink-0">
            <a
              href={whatsappLink(
                project
                  ? `Halo, saya ingin jadwal survei ke ${project.name}.`
                  : "Halo, saya ingin jadwal survei.",
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon icon={Call02Icon} aria-hidden="true" />
              Atur jadwal survei
            </a>
          </Button>
        </Reveal>
      </section>
    </>
  );
}
