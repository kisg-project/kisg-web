import { Suspense } from "react";
import { StickyHeader } from "@/components/shared/app-nav";
import { AgentBottomNav, AgentSidebar } from "./_components/agent-nav";
import { AgentBell, AgentGreeting } from "./_components/agent-greeting";

export default function AgentAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-feel portal-field portal-canvas portal-shell flex min-h-dvh flex-col text-sm lg:pl-(--rail-w)">
      <Suspense fallback={null}>
        <AgentSidebar />
      </Suspense>
      <StickyHeader>
        <div className="flex h-14 min-w-0 items-center gap-2.5 px-4 lg:px-6">
          <Suspense fallback={null}>
            <AgentGreeting />
          </Suspense>
          <div className="ml-auto flex items-center">
            <Suspense fallback={null}>
              <AgentBell />
            </Suspense>
          </div>
        </div>
      </StickyHeader>
      <main
        id="konten"
        className="flex w-full flex-1 flex-col gap-5 px-4 pt-4 pb-28 lg:px-6 lg:pb-12"
      >
        {children}
      </main>
      <Suspense fallback={null}>
        <AgentBottomNav />
      </Suspense>
    </div>
  );
}
