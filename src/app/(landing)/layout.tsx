import type { Metadata } from "next";
import { Suspense } from "react";
import { env } from "@/env";
import { LpFooter, LpHeader } from "@/features/landing-builder";
import { TrackingCapture } from "@/features/leads";
import { ConsentBanner, MetaPixel } from "@/features/meta";

export const metadata: Metadata = {
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site flex min-h-full flex-1 flex-col [--fab-offset:4.75rem] lg:[--fab-offset:0px]">
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Lewati ke konten
      </a>
      <LpHeader message="Halo, saya ingin info unit dan harga." />
      <main id="konten" className="flex-1">
        {children}
      </main>
      <LpFooter />
      <TrackingCapture />
      <Suspense fallback={null}>
        <MetaPixel pixelId={env.NEXT_PUBLIC_META_PIXEL_ID ?? null} />
      </Suspense>
      <ConsentBanner />
    </div>
  );
}
