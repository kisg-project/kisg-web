import type { Metadata } from "next";
import Link from "next/link";
import { SiteErrorScene } from "@/components/shared/site-error-scene";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/config/site";

export const metadata: Metadata = { title: "Halaman tidak ditemukan", robots: { index: false } };

export default function LandingNotFound() {
  return (
    <SiteErrorScene
      code="404"
      title="Penawaran ini sudah berakhir"
      description="Halaman penawaran ini tidak aktif lagi. Lihat proyek yang masih tersedia atau tanya promo terbaru ke marketing."
      actions={
        <>
          <Button asChild>
            <Link href="/proyek">Lihat proyek</Link>
          </Button>
          <Button asChild variant="outline">
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">
              Hubungi marketing
            </a>
          </Button>
        </>
      }
    />
  );
}
