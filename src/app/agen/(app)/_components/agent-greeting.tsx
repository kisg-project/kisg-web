import { requireAgentUser } from "@/features/agents/server";
import { NotificationBell } from "@/features/notifications";
import { greetingFor, greetingName } from "@/lib/format/greeting";

export async function AgentGreeting() {
  const user = await requireAgentUser();
  const greeting = greetingFor(new Date());
  const name = greetingName(user.agent.name) || "agen";
  const first = name.split(" ")[0] ?? name;
  return (
    <p className="flex min-w-0 items-center text-[0.9375rem] font-medium tracking-tight lg:text-lg">
      <span className="truncate sm:hidden">
        {greeting}, {first}!
      </span>
      <span className="hidden truncate sm:inline">
        {greeting}, {name}!
      </span>
    </p>
  );
}

export async function AgentBell() {
  const user = await requireAgentUser();
  return <NotificationBell userId={user.userId} href="/agen/notifikasi" />;
}
