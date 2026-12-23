import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { env } from "@/env";
import { ChatLauncher } from "@/features/chat";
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

export default function SiteLayout({ children }: LayoutProps<"/">) {
  const realtime =
    env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY
      ? { url: env.SUPABASE_URL, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }
      : null;
  return (
    <div className="site flex min-h-full flex-1 flex-col">
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Lewati ke konten
      </a>
      <SiteHeader />
      <main id="konten" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <ChatLauncher realtime={realtime} />
      <TrackingCapture />
      <Suspense fallback={null}>
        <MetaPixel pixelId={env.NEXT_PUBLIC_META_PIXEL_ID ?? null} />
      </Suspense>
      <ConsentBanner />
    </div>
  );
}
