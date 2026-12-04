import type { Metadata } from "next";
import { AppFrame } from "@/components/shared/app-frame";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: { default: "Portal Agen KIS Group", template: "%s | Portal Agen KIS Group" },
  robots: { index: false, follow: false, nocache: true },
};

export default function AgentLayout({ children }: LayoutProps<"/agen">) {
  return (
    <AppFrame>
      {children}
      <Toaster position="top-center" />
    </AppFrame>
  );
}
