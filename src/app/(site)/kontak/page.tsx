import type { Metadata } from "next";
import type { ReactNode } from "react";
import { InstagramIcon } from "@/components/shared/brand-icons";
import { Container } from "@/components/shared/container";
import { Reveal } from "@/components/shared/reveal";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { formatOfficeAddress, officeMapsUrl, siteConfig, whatsappLink } from "@/config/site";
import { LeadForm } from "@/features/leads";
import { pageMetadata } from "@/lib/seo/page-metadata";
import {
  ArrowUpRight01Icon,
  Location01Icon,
  Mail01Icon,
  WhatsappIcon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export const metadata: Metadata = pageMetadata({
  path: "/kontak",
  title: "Kontak",
  description: `Hubungi KIS Group lewat WhatsApp ${siteConfig.whatsapp.display}, email hallo@kisgroup.co.id, atau datang ke kantor pemasaran di Bekasi Utara.`,
});

function ContactRow({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-4 border-b border-neutral-200 py-6 first:pt-0 last:border-b-0 last:pb-0">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-serif-title text-primary-950">{title}</h2>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}

export default function ContactPage() {
  return (
    <>
      <PageHero
        title="Kontak"
        description="Tanya unit, harga, simulasi KPR, atau jadwal survei. Marketing kami membalas lewat WhatsApp."
        crumbs={[{ name: "Kontak", path: "/kontak" }]}
      />
      <section className="py-16 sm:py-20 lg:py-24">
        <Container className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <Reveal
            id="kirim-pesan"
            className="rounded-3xl border border-neutral-200 bg-card p-5 sm:p-8 lg:col-span-7"
          >
            <h2 className="text-headline text-primary-950">Kirim pesan</h2>
            <p className="mt-3 mb-8 text-lead text-subtle-foreground">
              Tinggalkan nama dan nomor WhatsApp. Marketing kami membalas di jam kerja.
            </p>
            <LeadForm formKind="kontak" idPrefix="kontak" />
          </Reveal>

          <Reveal delay={80} className="lg:col-span-5">
            <ul aria-label="Kontak KIS Group">
              <ContactRow
                icon={<Icon icon={WhatsappIcon} aria-hidden="true" className="size-5" />}
                title="WhatsApp marketing"
              >
                <p className="text-lg font-semibold tabular">{siteConfig.whatsapp.display}</p>
                <Button asChild className="mt-4">
                  <a
                    href={whatsappLink("Halo, saya ingin bertanya tentang rumah KIS Group.")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat lewat WhatsApp
                  </a>
                </Button>
              </ContactRow>
              <ContactRow
                icon={<Icon icon={Mail01Icon} aria-hidden="true" className="size-5" />}
                title="Email"
              >
                <ul aria-label="Alamat email" className="grid gap-3">
                  {siteConfig.emails.map((item) => (
                    <li key={item.address} className="min-w-0">
                      <p className="text-sm text-muted-foreground">{item.label}</p>
                      <a
                        href={`mailto:${item.address}`}
                        className="inline-flex min-h-11 items-center font-semibold break-all text-primary-700 underline-offset-4 hover:underline"
                      >
                        {item.address}
                      </a>
                    </li>
                  ))}
                </ul>
              </ContactRow>
              <ContactRow
                icon={<Icon icon={Location01Icon} aria-hidden="true" className="size-5" />}
                title="Kantor pemasaran"
              >
                <address className="text-subtle-foreground not-italic">
                  {formatOfficeAddress()}
                </address>
                <a
                  href={officeMapsUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary-700 underline-offset-4 hover:underline"
                >
                  Buka di Google Maps
                  <Icon
                    icon={ArrowUpRight01Icon}
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </a>
              </ContactRow>
              <ContactRow
                icon={<InstagramIcon aria-hidden="true" className="size-5" />}
                title="Instagram"
              >
                <a
                  href={siteConfig.instagram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline-offset-4 hover:underline"
                >
                  {siteConfig.instagram.handle}
                </a>
              </ContactRow>
            </ul>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
